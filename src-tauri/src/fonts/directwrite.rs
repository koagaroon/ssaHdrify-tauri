//! Resolve installed fonts via Windows. Only the file and the collection index
//! cross this boundary. Subsetting still validates and reads the file itself.
use std::path::PathBuf;
use std::sync::OnceLock;
use windows::core::{Interface, BOOL, HSTRING, PCWSTR};
use windows::Win32::Graphics::DirectWrite::*;

static FACTORY: OnceLock<IDWriteFactory> = OnceLock::new();

fn factory() -> windows::core::Result<&'static IDWriteFactory> {
    if let Some(factory) = FACTORY.get() {
        return Ok(factory);
    }
    // SAFETY: the bindings supply the requested interface IID and own the returned reference.
    let shared = unsafe { DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED)? };
    Ok(FACTORY.get_or_init(|| shared))
}

struct Query {
    name: HSTRING,
    weight: DWRITE_FONT_WEIGHT,
    style: DWRITE_FONT_STYLE,
}

impl Query {
    fn family_face(&self, family: &IDWriteFontFamily) -> windows::core::Result<IDWriteFontFace> {
        // SAFETY: all interfaces remain live for the call and all arguments are value types.
        unsafe {
            let font =
                family.GetFirstMatchingFont(self.weight, DWRITE_FONT_STRETCH_NORMAL, self.style)?;
            if font.GetWeight() != self.weight
                || font.GetSimulations() != DWRITE_FONT_SIMULATIONS_NONE
            {
                log::debug!("DirectWrite substituted a weight or simulated a style");
            }
            font.CreateFontFace()
        }
    }

    fn matching_face(
        &self,
        factory: &IDWriteFactory,
    ) -> windows::core::Result<Option<IDWriteFontFace>> {
        // SAFETY: name owns its NUL-terminated buffer, the out-parameters are writable,
        // and each returned index is used only with the collection that produced it.
        unsafe {
            let mut collection = None;
            factory.GetSystemFontCollection(&mut collection, false)?;
            let collection = collection.ok_or_else(windows::core::Error::empty)?;
            let mut index = 0;
            let mut exists = BOOL::default();
            collection.FindFamilyName(&self.name, &mut index, &mut exists)?;
            if exists.as_bool() {
                return self
                    .family_face(&collection.GetFontFamily(index)?)
                    .map(Some);
            }

            // Older Windows builds can lack the typographic family interface.
            if let Ok(newer) = factory.cast::<IDWriteFactory6>() {
                let families =
                    newer.GetSystemFontCollection(false, DWRITE_FONT_FAMILY_MODEL_TYPOGRAPHIC)?;
                families.FindFamilyName(&self.name, &mut index, &mut exists)?;
                if exists.as_bool() {
                    let family = families.GetFontFamily(index)?;
                    let matches = family.GetMatchingFonts(&[
                        DWRITE_FONT_AXIS_VALUE {
                            axisTag: DWRITE_FONT_AXIS_TAG_WEIGHT,
                            value: self.weight.0 as f32,
                        },
                        DWRITE_FONT_AXIS_VALUE {
                            axisTag: DWRITE_FONT_AXIS_TAG_ITALIC,
                            value: if self.style == DWRITE_FONT_STYLE_ITALIC {
                                1.0
                            } else {
                                0.0
                            },
                        },
                    ])?;
                    if matches.GetFontCount() > 0 {
                        let reference = matches.GetFontFaceReference(0)?;
                        if reference.GetLocality() != DWRITE_LOCALITY_LOCAL {
                            return Ok(None);
                        }
                        return Ok(Some(reference.CreateFontFace()?.cast()?));
                    }
                }
            }

            let Ok(factory3) = factory.cast::<IDWriteFactory3>() else {
                return Ok(None);
            };
            let set: IDWriteFontSet = if let Ok(newer) = factory.cast::<IDWriteFactory6>() {
                newer.GetSystemFontSet(false)?.cast()?
            } else {
                factory3.GetSystemFontSet()?
            };
            // A legacy family name can also be the full name of its regular face.
            // Match the family first so bold and italic requests survive that overlap.
            for property in [
                DWRITE_FONT_PROPERTY_ID_WIN32_FAMILY_NAME,
                DWRITE_FONT_PROPERTY_ID_FULL_NAME,
                DWRITE_FONT_PROPERTY_ID_POSTSCRIPT_NAME,
            ] {
                let matches = set.GetMatchingFonts2(&[DWRITE_FONT_PROPERTY {
                    propertyId: property,
                    propertyValue: PCWSTR(self.name.as_ptr()),
                    localeName: PCWSTR::null(),
                }])?;
                if matches.GetFontCount() == 0 {
                    continue;
                }
                if property == DWRITE_FONT_PROPERTY_ID_WIN32_FAMILY_NAME {
                    let grouped = factory3.CreateFontCollectionFromFontSet(&matches)?;
                    if grouped.GetFontFamilyCount() == 1 {
                        let family = grouped.GetFontFamily(0)?;
                        return self.family_face(&family).map(Some);
                    }
                } else if matches.GetFontCount() == 1 {
                    let reference = matches.GetFontFaceReference(0)?;
                    if reference.GetLocality() != DWRITE_LOCALITY_LOCAL {
                        return Ok(None);
                    }
                    return Ok(Some(reference.CreateFontFace()?.cast()?));
                }
                // Never choose arbitrarily between two faces with the same alias.
                return Ok(None);
            }
            Ok(None)
        }
    }
}

fn local_file(face: &IDWriteFontFace) -> Result<(PathBuf, u32), String> {
    // SAFETY: GetFiles receives a single slot only after the count query. The file
    // owns the reference key for both loader calls. The length excludes the NUL.
    unsafe {
        let mut count = 0;
        face.GetFiles(&mut count, None).map_err(report_error)?;
        if count != 1 {
            return Err("The selected system font needs exactly one local file".into());
        }
        let mut selected = None;
        face.GetFiles(&mut count, Some(&mut selected))
            .map_err(report_error)?;
        let file = selected
            .filter(|_| count == 1)
            .ok_or("No local system font file")?;
        let mut key = std::ptr::null_mut();
        let mut len = 0;
        file.GetReferenceKey(&mut key, &mut len)
            .map_err(report_error)?;
        if key.is_null() || len == 0 {
            return Err("Invalid system font reference".into());
        }
        let loader: IDWriteLocalFontFileLoader = file
            .GetLoader()
            .map_err(report_error)?
            .cast()
            .map_err(report_error)?;
        let size = loader
            .GetFilePathLengthFromKey(key, len)
            .map_err(report_error)? as usize;
        if !(1..32768).contains(&size) {
            return Err("Invalid system font path length".into());
        }
        let mut buffer = vec![0u16; size + 1];
        loader
            .GetFilePathFromKey(key, len, &mut buffer)
            .map_err(report_error)?;
        let path = decode_path(&buffer)?;
        Ok((path, face.GetIndex()))
    }
}

fn decode_path(buffer: &[u16]) -> Result<PathBuf, String> {
    let Some((&0, path)) = buffer.split_last() else {
        return Err("Invalid system font path".into());
    };
    if path.is_empty() || path.contains(&0) {
        return Err("Invalid system font path".into());
    }
    String::from_utf16(path)
        .map(PathBuf::from)
        .map_err(|_| "Invalid system font path encoding".into())
}

fn report_error(error: windows::core::Error) -> String {
    log::warn!("DirectWrite font lookup failed: {error}");
    "Windows could not resolve the system font file".into()
}

pub(super) fn lookup(
    family: &str,
    weight: u16,
    italic: bool,
) -> Result<Option<(PathBuf, u32)>, String> {
    let query = Query {
        name: HSTRING::from(family),
        weight: DWRITE_FONT_WEIGHT(i32::from(weight)),
        style: if italic {
            DWRITE_FONT_STYLE_ITALIC
        } else {
            DWRITE_FONT_STYLE_NORMAL
        },
    };
    query
        .matching_face(factory().map_err(report_error)?)
        .map_err(report_error)?
        .as_ref()
        .map(local_file)
        .transpose()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn system_paths_require_exactly_one_terminator_and_valid_utf16() {
        for path in [&[][..], &[0], &[65], &[65, 0, 66, 0], &[0xd800, 0]] {
            assert!(decode_path(path).is_err());
        }
        let path = "Example.ttf";
        assert_eq!(
            decode_path(&path.encode_utf16().chain([0]).collect::<Vec<_>>()).unwrap(),
            PathBuf::from(path)
        );
    }

    #[test]
    fn missing_family_is_a_miss_not_a_default_font() {
        assert_eq!(
            lookup("SSA synthetic absent family 791256", 600, true).unwrap(),
            None
        );
    }
}
