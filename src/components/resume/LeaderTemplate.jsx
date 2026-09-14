import { Fragment } from "react";
import PropTypes from "prop-types";
import {
  Document,
  Page,
  Text,
  View,
  Link,
  StyleSheet,
  Font,
} from "@react-pdf/renderer";
import { normalizeOrder } from "./resumeOrder";
import { withSettingsDefaults } from "./resumeSettings";
import {
  StylesContext,
  useStyles,
  isFilled,
  enabled,
  resolveSummary,
  sectionTitle,
  splitLines,
  dotList,
  pipeList,
  prettyUrl,
  normalizeUrl,
  personalShape,
  Bullet,
  BulletLines,
  ProjectLinks,
  SectionHeading,
  renderCustomSection,
} from "./pdfShared";

/* The Lato files in public/fonts have their "liga" GSUB feature renamed so
 * no ligatures are applied: ligature glyphs (ft, ti, fi, ffi) are dropped by
 * many ATS text extractors ("Software" -> "Sofware"). Keep that if you
 * replace the fonts.
 *
 * Visual match for the Nireen PDF:
 * centered letter-spaced caps name, gray title + "·" contact lines,
 * spaced-caps section titles over a thin gray rule, label-column skills,
 * "Company — Role" with gray right-aligned location · dates,
 * hanging dot bullets, Lato throughout. */

const FONT_DIR = `${import.meta.env.BASE_URL}fonts`;
Font.register({
  family: "Lato",
  fonts: [
    { src: `${FONT_DIR}/Lato-Regular.ttf` },
    { src: `${FONT_DIR}/Lato-Bold.ttf`, fontWeight: "bold" },
    { src: `${FONT_DIR}/Lato-Italic.ttf`, fontStyle: "italic" },
    {
      src: `${FONT_DIR}/Lato-BoldItalic.ttf`,
      fontWeight: "bold",
      fontStyle: "italic",
    },
  ],
});
Font.registerHyphenationCallback((word) => [word]);

const C = {
  text: "#1f1f1f",
  muted: "#5f5f5f",
  rule: "#9e9e9e",
};

function makeStyles(s) {
  const base = s.fontSize;
  return StyleSheet.create({
    page: {
      paddingTop: s.margin + 4,
      paddingBottom: s.margin + 4,
      paddingLeft: s.margin + 12,
      paddingRight: s.margin + 12,
      fontFamily: "Lato",
      fontSize: base,
      color: C.text,
      lineHeight: s.lineHeight,
    },
    header: { marginBottom: 4, alignItems: "center" },
    name: {
      fontWeight: "bold",
      fontSize: s.nameSize - 2,
      textTransform: "uppercase",
      letterSpacing: 0.8,
      lineHeight: 1.2,
      marginBottom: 4,
      textAlign: "center",
    },
    jobTitle: {
      fontSize: base,
      color: C.muted,
      textAlign: "center",
      marginBottom: 2,
    },
    contactLine: {
      fontSize: base - 1,
      color: C.muted,
      textAlign: "center",
    },
    link: { color: C.muted, textDecoration: "none" },
    sep: { color: C.muted },
    section: { marginTop: s.sectionGap },
    // Keep letterSpacing small: wider gaps make ATS parsers read each
    // letter as a word ("P R O F E S S I O N A L").
    sectionTitle: {
      fontWeight: "bold",
      fontSize: base + 0.5,
      letterSpacing: 0.6,
      textTransform: "uppercase",
    },
    rule: {
      borderBottomWidth: 0.6,
      borderBottomColor: C.rule,
      marginTop: 2,
      marginBottom: 6,
    },
    summary: { fontSize: base },
    skillRow: { flexDirection: "row", marginTop: 3 },
    skillLabel: { width: 118, paddingRight: 8, fontWeight: "bold" },
    skillValue: { flex: 1 },
    entry: { marginTop: s.entryGap },
    entryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
    },
    entryTitle: { flex: 1, paddingRight: 10, fontSize: base },
    entryStrong: { fontWeight: "bold" },
    projectTitle: { fontSize: base },
    entryRight: { fontSize: base - 1, color: C.muted, paddingTop: 0.5 },
    projectTech: { fontStyle: "italic", color: C.muted },
    projectLink: {
      fontWeight: "normal",
      fontStyle: "normal",
      color: C.text,
      textDecoration: "underline",
    },
    bulletRow: { flexDirection: "row", marginTop: 2.5, paddingLeft: 2 },
    bulletDot: { width: 10, fontSize: base, color: C.text },
    bulletText: { flex: 1, fontSize: base },
    // "# lines": bold project/product name, lighter italic details after " · ".
    subHeading: {
      fontWeight: "bold",
      fontSize: base,
      color: C.text,
      marginTop: 5,
      marginBottom: 1,
    },
    subHeadingMeta: {
      fontWeight: "normal",
      fontStyle: "italic",
      color: C.muted,
    },
    certRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 3,
    },
    certText: { flex: 1, paddingRight: 10 },
    fieldRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 2,
    },
    fieldText: { fontSize: base },
    fieldPara: { fontSize: base, marginTop: 2 },
    fBold: { fontWeight: "bold", fontStyle: "normal" },
    fItalic: { fontWeight: "normal", fontStyle: "italic" },
    fNormal: { fontWeight: "normal", fontStyle: "normal" },
  });
}

function HeaderContact({ personal }) {
  const styles = useStyles();
  const items = [];
  if (isFilled(personal.location)) items.push({ text: personal.location });
  if (isFilled(personal.phone)) items.push({ text: personal.phone });
  if (isFilled(personal.email))
    items.push({ text: personal.email, href: `mailto:${personal.email}` });
  for (const key of ["linkedin", "github", "website"]) {
    if (isFilled(personal[key]))
      items.push({
        text: prettyUrl(personal[key]),
        href: normalizeUrl(personal[key]),
      });
  }
  if (!items.length) return null;
  return (
    <Text style={styles.contactLine}>
      {items.map((it, i) => (
        <Text key={i}>
          {i > 0 ? <Text style={styles.sep}>{"  ·  "}</Text> : null}
          {it.href ? (
            <Link src={it.href} style={styles.link}>
              {it.text}
            </Link>
          ) : (
            <Text>{it.text}</Text>
          )}
        </Text>
      ))}
    </Text>
  );
}

/* Two-column "label | values" rows (Core Competencies, Technical Skills). */
function labelTable(title, rows, styles) {
  const filled = rows.filter((r) => isFilled(r.value));
  if (!filled.length) return null;
  return (
    <>
      <SectionHeading title={title} />
      {filled.map((r, i) =>
        isFilled(r.label) ? (
          <View key={i} style={styles.skillRow} wrap={false}>
            <Text style={styles.skillLabel}>{r.label}</Text>
            <Text style={styles.skillValue}>{r.value}</Text>
          </View>
        ) : (
          <Bullet key={i}>{r.value}</Bullet>
        )
      )}
    </>
  );
}

const joinDot = (...parts) => parts.filter(isFilled).join("  ·  ");

export default function LeaderTemplate({ data }) {
  const {
    personal = {},
    competencies: allCompetencies,
    skills: allSkills,
    experience: allExperience,
    projects: allProjects,
    education: allEducation,
    certifications: allCertifications,
    customSections = [],
    disabledSections = [],
  } = data;

  const settings = withSettingsDefaults(data.settings);
  const styles = makeStyles(settings);
  const summary = resolveSummary(data);

  const competencies = (allCompetencies || [])
    .filter(enabled)
    .map((r) => ({ ...r, value: dotList(r.value) }));
  const skills = (allSkills || []).filter(enabled);
  const experience = (allExperience || []).filter(enabled);
  const projects = (allProjects || []).filter(enabled);
  const education = (allEducation || []).filter(enabled);
  const certifications = (allCertifications || []).filter(enabled);

  const nodes = {
    summary: isFilled(summary) ? (
      <>
        <SectionHeading title={sectionTitle(data, "summary", "Professional Summary")} />
        <Text style={styles.summary}>{summary}</Text>
      </>
    ) : null,

    competencies: labelTable(sectionTitle(data, "competencies", "Core Competencies"), competencies, styles),
    skills: labelTable(sectionTitle(data, "skills", "Technical Skills"), skills, styles),

    experience: experience.some(
      (e) => isFilled(e.company) || isFilled(e.role) || splitLines(e.bullets).length
    ) ? (
      <>
        <SectionHeading title={sectionTitle(data, "experience", "Professional Experience")} />
        {experience.map((e, i) => {
          const bullets = splitLines(e.bullets);
          if (!isFilled(e.company) && !isFilled(e.role) && !bullets.length)
            return null;
          const right = joinDot(e.location, e.dates);
          return (
            <View key={i} style={styles.entry}>
              <View wrap={false} minPresenceAhead={40}>
                <View style={styles.entryRow}>
                  <Text style={styles.entryTitle}>
                    {isFilled(e.company) ? (
                      <Text style={styles.entryStrong}>{e.company}</Text>
                    ) : null}
                    {isFilled(e.company) && isFilled(e.role) ? " — " : ""}
                    {isFilled(e.role) ? e.role : ""}
                  </Text>
                  {right ? <Text style={styles.entryRight}>{right}</Text> : null}
                </View>
              </View>
              <BulletLines lines={bullets} />
            </View>
          );
        })}
      </>
    ) : null,

    projects: projects.some(
      (p) => isFilled(p.name) || splitLines(p.bullets).length
    ) ? (
      <>
        <SectionHeading title={sectionTitle(data, "projects", "Projects")} />
        {projects.map((p, i) => {
          const bullets = splitLines(p.bullets);
          if (!isFilled(p.name) && !bullets.length) return null;
          return (
            <View key={i} style={styles.entry}>
              <View wrap={false} minPresenceAhead={40}>
                <Text style={styles.projectTitle}>
                  <Text style={styles.entryStrong}>{p.name}</Text>
                  {isFilled(p.tech) ? (
                    <Text style={styles.projectTech}>{` — ${p.tech}`}</Text>
                  ) : null}
                  <ProjectLinks project={p} />
                </Text>
              </View>
              <BulletLines lines={bullets} />
            </View>
          );
        })}
      </>
    ) : null,

    education: education.some(
      (e) => isFilled(e.school) || isFilled(e.degree)
    ) ? (
      <>
        <SectionHeading title={sectionTitle(data, "education", "Education")} />
        {education.map((e, i) => {
          if (!isFilled(e.school) && !isFilled(e.degree)) return null;
          const right = joinDot(e.location, e.dates);
          return (
            <View key={i} style={[styles.entry, styles.entryRow]} wrap={false}>
              <Text style={styles.entryTitle}>
                {isFilled(e.degree) ? (
                  <Text style={styles.entryStrong}>{e.degree}</Text>
                ) : null}
                {isFilled(e.degree) && isFilled(e.school) ? " — " : ""}
                {isFilled(e.school) ? e.school : ""}
              </Text>
              {right ? <Text style={styles.entryRight}>{right}</Text> : null}
            </View>
          );
        })}
      </>
    ) : null,

    certifications: certifications.some((c) => isFilled(c.text)) ? (
      <>
        <SectionHeading title={sectionTitle(data, "certifications", "Certifications & Training")} />
        {certifications
          .filter((c) => isFilled(c.text))
          .map((c, i) => (
            <View key={i} style={styles.certRow} wrap={false}>
              <Text style={styles.certText}>{c.text}</Text>
              {isFilled(c.date) ? (
                <Text style={styles.entryRight}>{c.date}</Text>
              ) : null}
            </View>
          ))}
      </>
    ) : null,
  };

  for (const sec of customSections) {
    if (!sec || !sec.id) continue;
    nodes[sec.id] = renderCustomSection(sec, styles);
  }

  const order = normalizeOrder(data);
  const hidden = new Set(disabledSections);

  return (
    <StylesContext.Provider value={styles}>
        <Document title={personal.name || "Resume"} author={personal.name || ""}>
          <Page size={settings.pageSize} style={styles.page}>
            <View style={styles.header}>
              <Text style={styles.name}>{personal.name || "Your Name"}</Text>
              {isFilled(personal.title) ? (
                <Text style={styles.jobTitle}>{pipeList(personal.title)}</Text>
              ) : null}
              <HeaderContact personal={personal} />
            </View>

            {order.map((key) =>
              !hidden.has(key) && nodes[key] ? (
                <Fragment key={key}>{nodes[key]}</Fragment>
              ) : null
            )}
          </Page>
        </Document>
    </StylesContext.Provider>
  );
}

HeaderContact.propTypes = { personal: personalShape.isRequired };
LeaderTemplate.propTypes = { data: PropTypes.object.isRequired };
