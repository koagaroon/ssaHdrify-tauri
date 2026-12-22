//! Character-level checks and small, generated regression fonts.

use super::{
    layout_tests::{synthetic_font, GLYPH_COUNT},
    padded_codepoints, subset_with_index,
};
use read_fonts::{FontRef, TableProvider};
use skrifa::{
    instance::Size,
    outline::{pen::PathElement, DrawSettings},
    MetadataProvider,
};
use write_fonts::{
    tables::{
        cmap::{Cmap, PlatformId},
        fvar::{AxisInstanceArrays, Fvar, VariationAxisRecord},
        hvar::Hvar,
        name::{Name, NameRecord},
        variations::{
            ItemVariationData, ItemVariationStore, RegionAxisCoordinates, VariationRegion,
            VariationRegionList,
        },
    },
    types::{F2Dot14, Fixed, GlyphId, NameId, Tag},
    FontBuilder,
};

/// Glyph IDs change during subsetting. Compare the paths and advances selected
/// by each character, including characters absent from the source.
pub(super) fn verify_characters(
    original: &[u8],
    index: u32,
    bytes: &[u8],
    points: &[u32],
) -> Result<(), String> {
    let source = FontRef::from_index(original, index).map_err(|e| e.to_string())?;
    let subset = FontRef::new(bytes).map_err(|e| e.to_string())?;
    let before = source.charmap();
    let after = subset.charmap();
    let original_outlines = source.outline_glyphs();
    let subset_outlines = subset.outline_glyphs();
    let weights: &[f32] = if source.axes().get_by_tag(Tag::new(b"wght")).is_some() {
        &[100., 250., 400., 700., 900.]
    } else {
        &[400.]
    };
    let size = Size::unscaled();
    for &weight in weights {
        let original_location = source.axes().location([("wght", weight)]);
        let subset_location = subset.axes().location([("wght", weight)]);
        let original_metrics = source.glyph_metrics(size, &original_location);
        let subset_metrics = subset.glyph_metrics(size, &subset_location);
        for &cp in points {
            let (old, new) = match (before.map(cp), after.map(cp)) {
                (None, None) => continue,
                (Some(old), Some(new)) => (old, new),
                _ => return Err(format!("Changed character coverage at U+{cp:04X}")),
            };
            let width = original_metrics.advance_width(old);
            if width.is_none() || width != subset_metrics.advance_width(new) {
                return Err(format!("Changed advance for U+{cp:04X} at weight {weight}"));
            }
            let mut paths = [Vec::<PathElement>::new(), Vec::new()];
            for ((outlines, id, location), path) in [
                (&original_outlines, old, &original_location),
                (&subset_outlines, new, &subset_location),
            ]
            .into_iter()
            .zip(&mut paths)
            {
                let glyph = outlines
                    .get(id)
                    .ok_or_else(|| format!("No outline for U+{cp:04X}"))?;
                glyph
                    .draw(DrawSettings::unhinted(size, location), path)
                    .map_err(|e| format!("Cannot draw U+{cp:04X}: {e}"))?;
            }
            if paths[0] != paths[1] {
                return Err(format!("Changed outline for U+{cp:04X} at weight {weight}"));
            }
        }
    }
    Ok(())
}

fn subset_checked(bytes: &[u8], points: &[u32]) -> Vec<u8> {
    let result = subset_with_index(bytes, 0, points).unwrap();
    verify_characters(bytes, 0, &result, points).unwrap();
    result
}

#[test]
fn drops_redundant_monochrome_bitmaps_but_refuses_bitmap_only_input() {
    let source = synthetic_font(false);
    let mut builder = FontBuilder::new();
    for tag in [b"EBDT", b"EBLC", b"EBSC"] {
        builder.add_raw(Tag::new(tag), vec![0u8; 8192]);
    }
    let bitmap_only = builder.build();
    let err = subset_with_index(&bitmap_only, 0, &[65]).unwrap_err();
    assert!(err.contains("bitmap"), "{err}");

    let font = FontBuilder::new()
        .copy_missing_tables(FontRef::new(&bitmap_only).unwrap())
        .copy_missing_tables(FontRef::new(&source).unwrap())
        .build();
    let original = FontRef::new(&font).unwrap();
    for tag in [b"EBDT", b"EBLC", b"EBSC"] {
        assert!(original.data_for_tag(Tag::new(tag)).is_some());
    }
    let padded = FontBuilder::new()
        .add_raw(Tag::new(b"glyf"), vec![0u8])
        .add_raw(Tag::new(b"loca"), vec![0u8; 4 * (GLYPH_COUNT as usize + 1)])
        .copy_missing_tables(original)
        .build();
    let err = subset_with_index(&padded, 0, &[65]).unwrap_err();
    assert!(err.contains("bitmap"), "{err}");

    let bytes = subset_checked(&font, &[65]);
    let subset = FontRef::new(&bytes).unwrap();
    assert!(subset.glyf().is_ok());
    for tag in [b"EBDT", b"EBLC", b"EBSC"] {
        assert!(subset.data_for_tag(Tag::new(tag)).is_none());
    }
    assert!(bytes.len() < font.len() / 10);
}

#[test]
fn implicit_width_deltas_follow_renumbered_glyphs() {
    let base = synthetic_font(false);
    let axis = VariationAxisRecord::new(
        Tag::new(b"wght"),
        Fixed::from_i32(100),
        Fixed::from_i32(100),
        Fixed::from_i32(900),
        0,
        NameId::new(256),
    );
    let fvar = Fvar::new(AxisInstanceArrays::new(vec![axis], vec![]));
    let region = VariationRegion::new(vec![RegionAxisCoordinates::new(
        F2Dot14::ZERO,
        F2Dot14::ONE,
        F2Dot14::ONE,
    )]);
    let deltas = (0..GLYPH_COUNT).map(|id| (id * 8) as u8).collect();
    let data = ItemVariationData::new(GLYPH_COUNT, 0, vec![0], deltas);
    let store =
        ItemVariationStore::new(VariationRegionList::new(1, vec![region]), vec![Some(data)]);
    let hvar = Hvar::new(store, None, None, None);
    let font = FontBuilder::new()
        .add_table(&fvar)
        .unwrap()
        .add_table(&hvar)
        .unwrap()
        .copy_missing_tables(FontRef::new(&base).unwrap())
        .build();

    let bytes = subset_checked(&font, &[65, 105]);
    let subset = FontRef::new(&bytes).unwrap();
    let id = subset.charmap().map('A').unwrap();
    assert_ne!(id, GlyphId::new(7));
    let location = subset.axes().location([("wght", 900.)]);
    let metrics = subset.glyph_metrics(Size::unscaled(), &location);
    assert_eq!(metrics.advance_width(id), Some(570. + 56.));
}

#[test]
fn windows_symbols_keep_their_low_byte_aliases_and_legacy_names() {
    let base = synthetic_font(false);
    let mut cmap = Cmap::from_mappings([
        ('\u{F041}', GlyphId::new(7)),
        ('\u{F042}', GlyphId::new(4)),
        ('\u{F043}', GlyphId::new(9)),
        ('D', GlyphId::new(2)),
    ])
    .unwrap();
    cmap.encoding_records
        .retain(|rec| rec.platform_id == PlatformId::Windows);
    cmap.encoding_records[0].encoding_id = 0;
    let name = Name::new(vec![
        NameRecord::new(
            1,
            0,
            0,
            NameId::FAMILY_NAME,
            String::from("Ornaments").into(),
        ),
        NameRecord::new(
            3,
            0,
            0x409,
            NameId::FAMILY_NAME,
            String::from("Shapes").into(),
        ),
    ]);
    let font = FontBuilder::new()
        .add_table(&cmap)
        .unwrap()
        .add_table(&name)
        .unwrap()
        .copy_missing_tables(FontRef::new(&base).unwrap())
        .build();
    for points in [vec![65, 0xf042, 68], padded_codepoints(vec![0xf042])] {
        let bytes = subset_checked(&font, &points);
        let subset = FontRef::new(&bytes).unwrap();
        let map = subset.charmap();
        assert!(map.is_symbol());
        assert!(map.map('A').is_some());
        assert_eq!(map.map('A'), map.map(0xf041u32));
        assert_eq!(map.map('B'), map.map(0xf042u32));
        assert!(map.map('D').is_some());
        assert_eq!(map.map('C').is_some(), points.contains(&67));
        let names = subset.name().unwrap();
        assert_eq!(names.count(), 2);
        assert!(names
            .name_record()
            .iter()
            .any(|rec| rec.platform_id() == 3 && rec.encoding_id() == 0));
    }

    let empty = subset_checked(&font, &[0x20, 0x4e2d]);
    let subset = FontRef::new(&empty).unwrap();
    assert!(subset.charmap().is_symbol());
    assert_eq!(subset.charmap().map('A'), None);
    assert_eq!(subset.charmap().map(0xffffu32), None);
    assert_eq!(subset.maxp().unwrap().num_glyphs(), 1);
}

#[test]
fn ordinary_unicode_fonts_do_not_gain_symbol_aliases() {
    let base = synthetic_font(false);
    let cmap =
        Cmap::from_mappings([('\u{F041}', GlyphId::new(7)), ('B', GlyphId::new(4))]).unwrap();
    let font = FontBuilder::new()
        .add_table(&cmap)
        .unwrap()
        .copy_missing_tables(FontRef::new(&base).unwrap())
        .build();
    let bytes = subset_checked(&font, &[65, 66]);
    let subset = FontRef::new(&bytes).unwrap();
    assert!(!subset.charmap().is_symbol());
    assert_eq!(subset.charmap().map(0xf041u32), None);
}

// CFF1 with a single Top DICT pointing to a CharStrings INDEX at byte 24.
// Each glyph draws a different triangle so copying the old INDEX is observable.
fn compact_font() -> Vec<u8> {
    let mut cff = vec![
        1,
        0,
        4,
        4, // Header
        0,
        1,
        1,
        1,
        5,
        b'T',
        b'e',
        b's',
        b't', // Name
        0,
        1,
        1,
        1,
        3,
        139 + 24,
        17, // Top DICT
        0,
        0,
        0,
        0, // Empty String and Global Subr INDEXes
    ];
    cff.extend(GLYPH_COUNT.to_be_bytes());
    cff.push(1);
    for i in 0..=GLYPH_COUNT as u8 {
        cff.push(1 + 9 * i);
    }
    for i in 0..GLYPH_COUNT as u8 {
        cff.extend([139, 139, 21, 149 + i, 139, 129 - i, 159, 5, 14]);
    }
    let base = synthetic_font(false);
    let font = FontRef::new(&base).unwrap();
    let mut builder = FontBuilder::new();
    for tag in [b"head", b"hhea", b"hmtx", b"cmap"] {
        let tag = Tag::new(tag);
        builder.add_raw(tag, font.data_for_tag(tag).unwrap());
    }
    let mut maxp = 0x0000_5000u32.to_be_bytes().to_vec();
    maxp.extend(GLYPH_COUNT.to_be_bytes());
    builder.add_raw(Tag::new(b"maxp"), maxp);
    builder.add_raw(Tag::new(b"CFF "), cff);
    builder.add_raw(Tag::new(b"GSUB"), vec![0, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
    builder.build()
}

#[test]
fn empty_substitution_header_does_not_block_compact_outline_renumbering() {
    let font = compact_font();
    let bytes = subset_checked(&font, &[65, 105]);
    let subset = FontRef::new(&bytes).unwrap();
    assert!(subset.data_for_tag(Tag::new(b"GSUB")).is_none());
    assert_eq!(subset.maxp().unwrap().num_glyphs(), 3);
    let cff = subset.data_for_tag(Tag::new(b"CFF ")).unwrap();
    let outlines = read_fonts::ps::cff::CffFontRef::new_cff(cff.as_bytes(), 0, None).unwrap();
    assert_eq!(outlines.num_glyphs(), 3);
    assert_ne!(subset.charmap().map('A'), Some(GlyphId::new(7)));
}
