// Git may materialize LF source as CRLF on Windows. Compare the same stylesheet
// text without rewriting a checkout or ignoring any non-line-ending changes.
export const normalizeStyleText=source=>source.replace(/\r\n/g,'\n');
