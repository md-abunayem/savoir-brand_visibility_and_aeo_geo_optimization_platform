import { ApiError } from "./ApiError.js";

/** RFC 4180-style quoted fields, including escaped quotes and embedded newlines. */
export function parseCsvRows(csv: string, maxDataRows: number, label: string): string[][] {
  if (Buffer.byteLength(csv, "utf8") > 1024 * 1024) {
    throw new ApiError(413, "CSV exceeds 1 MB", "PAYLOAD_TOO_LARGE");
  }
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  const invalid = () => new ApiError(400, `Invalid ${label} CSV`, "INVALID_CSV");
  const finishField = () => {
    row.push(field);
    field = "";
    closed = false;
  };
  const finishRow = () => {
    finishField();
    if (row.some((value) => value.trim())) rows.push(row);
    row = [];
    if (rows.length > maxDataRows + 1)
      throw new ApiError(400, `Import at most ${maxDataRows} ${label}s`, "VALIDATION_ERROR");
  };
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i]!;
    if (quoted) {
      if (c === '"') {
        if (csv[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += c;
    } else if (c === '"') {
      if (field || closed) throw invalid();
      quoted = true;
    } else if (c === ",") finishField();
    else if (c === "\r" || c === "\n") {
      if (c === "\r" && csv[i + 1] === "\n") i++;
      finishRow();
    } else {
      if (closed) throw invalid();
      field += c;
    }
  }
  if (quoted) throw invalid();
  if (field || row.length || closed) finishRow();
  return rows;
}
