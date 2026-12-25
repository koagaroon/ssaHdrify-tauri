import { useEffect, useState } from "react";
import { useI18n } from "../i18n/useI18n";
import { sanitizeError, sanitizeForDialog } from "./dedup-helpers";
import { decodedTextSample } from "./encoding-preview";
import {
  fileNameFromPath,
  readTextDetectEncoding,
  textDecodingWarnings,
  textDecodingInfo,
  type TextDecodingInfo,
} from "./tauri-api";

const encodings = [
  "UTF-8",
  "UTF-16LE",
  "UTF-16BE",
  "GBK",
  "GB18030",
  "Big5",
  "Shift_JIS",
  "EUC-JP",
  "ISO-2022-JP",
  "EUC-KR",
  "windows-874",
  "windows-1250",
  "windows-1251",
  "windows-1252",
  "windows-1253",
  "windows-1254",
  "windows-1255",
  "windows-1256",
  "windows-1257",
  "windows-1258",
  "KOI8-R",
  "KOI8-U",
  "IBM866",
  "ISO-8859-2",
  "ISO-8859-3",
  "ISO-8859-4",
  "ISO-8859-5",
  "ISO-8859-6",
  "ISO-8859-7",
  "ISO-8859-8",
  "ISO-8859-8-I",
  "ISO-8859-10",
  "ISO-8859-13",
  "ISO-8859-14",
  "ISO-8859-15",
  "ISO-8859-16",
  "macintosh",
  "x-mac-cyrillic",
];

const controlStyle = {
  background: "var(--bg-input)",
  color: "var(--text-primary)",
  border: "1px solid var(--border)",
};

interface Props {
  filePaths: string[];
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  inputLocked?: boolean;
  utf8Output?: boolean;
  onUtf8OutputChange?: (value: boolean) => void;
}

function TextPreview({ path, encoding }: { path: string; encoding: string }) {
  const { t } = useI18n();
  const [preview, setPreview] = useState<(TextDecodingInfo & { sample: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = sanitizeForDialog(fileNameFromPath(path));
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void readTextDetectEncoding(path, encoding)
        .then((read) => {
          if (!active) return;
          setPreview({ ...textDecodingInfo(read), sample: decodedTextSample(read.text) });
        })
        .catch((reason: unknown) => {
          if (active) setError(sanitizeError(reason));
        });
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, encoding]);

  if (error !== null) return <p role="alert">{t("msg_read_error", name, error)}</p>;
  if (!preview) return <p role="status">{t("encoding_reading")}</p>;
  return (
    <div className="space-y-1" aria-live="polite">
      <p className="break-all font-medium">
        {name} · {preview.encodingId}
      </p>
      {textDecodingWarnings(preview, name, t).map((warning) => (
        <p key={warning} className="font-medium">
          {warning}
        </p>
      ))}
      <pre
        className="max-h-36 overflow-auto whitespace-pre-wrap break-all rounded-lg p-2"
        style={controlStyle}
      >
        {preview.sample || t("encoding_empty")}
      </pre>
    </div>
  );
}

export function SubtitleEncodingControls({
  filePaths,
  value,
  onChange,
  disabled,
  inputLocked,
  utf8Output,
  onUtf8OutputChange,
}: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const current = index < filePaths.length ? index : 0;
  const path = filePaths[current];
  return (
    <div className="space-y-2 text-sm" style={{ color: "var(--text-primary)" }}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2">
          {t("encoding_input")}
          <select
            className="rounded-lg px-2 py-1"
            style={controlStyle}
            value={value}
            disabled={disabled || inputLocked}
            onChange={(event) => onChange(event.target.value)}
          >
            <option value="auto">{t("encoding_auto")}</option>
            {encodings.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {onUtf8OutputChange && (
          <label className="flex items-center gap-2">
            {t("encoding_output")}
            <select
              className="rounded-lg px-2 py-1"
              style={controlStyle}
              value={utf8Output ? "utf-8" : "original"}
              disabled={disabled}
              onChange={(event) => onUtf8OutputChange(event.target.value === "utf-8")}
            >
              <option value="original">{t("encoding_original")}</option>
              <option value="utf-8">{t("encoding_utf8")}</option>
            </select>
          </label>
        )}
        {path && (
          <button
            type="button"
            aria-expanded={open}
            className="rounded-lg px-3 py-1"
            style={controlStyle}
            disabled={disabled}
            onClick={() => setOpen(!open)}
          >
            {t(open ? "encoding_hide_preview" : "encoding_preview")}
          </button>
        )}
      </div>
      <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
        {t("encoding_batch_hint")}
      </p>
      {open && path && (
        <>
          {filePaths.length > 1 && (
            <label className="flex items-center gap-2">
              {t("encoding_preview_file")}
              <select
                className="min-w-0 max-w-full truncate rounded-lg px-2 py-1"
                style={controlStyle}
                disabled={disabled}
                value={current}
                onChange={(event) => setIndex(Number(event.target.value))}
              >
                {filePaths.map((file, i) => (
                  <option key={file} value={i}>
                    {i + 1}. {sanitizeForDialog(fileNameFromPath(file))}
                  </option>
                ))}
              </select>
            </label>
          )}
          <TextPreview key={JSON.stringify([path, value])} path={path} encoding={value} />
        </>
      )}
    </div>
  );
}
