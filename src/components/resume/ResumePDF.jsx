// ─────────────────────────────────────────────────────────────────────
// Template router. Every resume stores a `templateId`; this picks the
// matching layout component and hands it the resume it should render.
// The layouts themselves live in ClassicTemplate / ProfileTemplate /
// ExecutiveTemplate / LeaderTemplate — each returns its own complete <Document>.
// ─────────────────────────────────────────────────────────────────────
import PropTypes from "prop-types";
import { activeResume } from "./pdfShared";
import { resolveTemplateId } from "./templates";
import ClassicTemplate from "./ClassicTemplate";
import ProfileTemplate from "./ProfileTemplate";
import ExecutiveTemplate from "./ExecutiveTemplate";
import LeaderTemplate from "./LeaderTemplate";

const LAYOUTS = {
  classic: ClassicTemplate,
  profile: ProfileTemplate,
  executive: ExecutiveTemplate,
  leader: LeaderTemplate,
};

// Characters the embedded fonts have no glyph for. They render as nothing,
// so "AI-Assisted" typed with a non-breaking hyphen prints and parses as "AIAssisted".
const UNSUPPORTED_CHARS = [
  [/[\u2010\u2011]/g, "-"], // hyphen, non-breaking hyphen
  [/[\u00ad\u200b-\u200d\u2060\ufeff]/g, ""], // soft hyphen, zero-width chars
];

function sanitize(value) {
  if (typeof value === "string")
    return UNSUPPORTED_CHARS.reduce((s, [re, rep]) => s.replace(re, rep), value);
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, sanitize(v)])
    );
  return value;
}

export default function ResumePDF({ data: rawData }) {
  // Accept either a single resume or a multi-resume store (the admin view
  // hands us the raw cloud document); render the active one either way.
  const data = sanitize(activeResume(rawData));
  const Layout = LAYOUTS[resolveTemplateId(data.templateId)];
  return <Layout data={data} />;
}

ResumePDF.propTypes = {
  data: PropTypes.object.isRequired,
};
