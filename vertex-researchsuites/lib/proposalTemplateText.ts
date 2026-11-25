// Fixed wording for Chapter 3 and the template headings of the proposal.
// The app writes these sentences; the AI never changes them.
export type StudyType = 'quantitative' | 'qualitative' | 'mixed';

export const ENGINE = 'Standard Statistical Analysis Engine';
export const CLEANING = 'Vertex ResearchSuite Data Cleaning Engine';

// Tests the analysis engine can really run (proven in the code).
export const ENGINE_TESTS = [
  't-test', 'Mann-Whitney U test', 'ANOVA', 'Kruskal-Wallis test',
  'two-way ANOVA', 'Pearson correlation', 'Spearman correlation',
  'regression', 'chi-square test',
];

export function hasHypotheses(t: StudyType): boolean {
  return t !== 'qualitative';
}

// Taro Yamane (1967): n = N / (1 + N * e^2), e = 0.05 (e^2 = 0.0025), plus 10% for non-response.
export function yamane(N: number): { n: number; distributed: number } {
  if (!(N > 0)) return { n: 0, distributed: 0 };
  const n = Math.ceil(Number((N / (1 + N * 0.0025)).toFixed(6)));
  return { n, distributed: Math.ceil(Number((n * 1.1).toFixed(6))) };
}

export interface Heading { num: string; title: string }
export interface Chapter { name: string; title: string; headings: Heading[] }

export const CHAPTERS: Chapter[] = [
  { name: 'CHAPTER ONE', title: 'INTRODUCTION', headings: [
    { num: '1.1', title: 'Background to the Study' },
    { num: '1.2', title: 'Statement of the Problem' },
    { num: '1.3', title: 'Aim and Objectives of the Study' },
    { num: '1.4', title: 'Research Questions' },
    { num: '1.5', title: 'Research Hypotheses' },
    { num: '1.6', title: 'Significance of the Study' },
    { num: '1.7', title: 'Scope / Delimitation of the Study' },
    { num: '1.8', title: 'Operational Definition of Terms' },
  ] },
  { name: 'CHAPTER TWO', title: 'LITERATURE REVIEW', headings: [
    { num: '2.1', title: 'Conceptual Review' },
    { num: '2.2', title: 'Empirical Review' },
    { num: '2.3', title: 'Theoretical Framework' },
    { num: '2.4', title: 'Summary of Literature Review and Gap in Knowledge' },
  ] },
  { name: 'CHAPTER THREE', title: 'RESEARCH METHODOLOGY', headings: [
    { num: '3.1', title: 'Research Design' },
    { num: '3.2', title: 'Population of the Study' },
    { num: '3.3', title: 'Sample Size and Sampling Technique' },
    { num: '3.4', title: 'Research Instrument' },
    { num: '3.5', title: 'Validity and Reliability of the Instrument' },
    { num: '3.6', title: 'Method of Data Collection' },
    { num: '3.7', title: 'Method of Data Analysis' },
    { num: '3.8', title: 'Ethical Considerations' },
  ] },
];

export const DESIGN_TEXT: Record<StudyType, string> = {
  quantitative:
    'This study will adopt a descriptive survey research design. This design is considered appropriate because it enables the researcher to systematically collect quantitative data from a representative sample of the population in their natural setting without manipulating any variables, thereby allowing for objective description and statistical testing of relationships among the study variables.',
  qualitative:
    'This study will adopt a qualitative exploratory research design. This design is considered appropriate because it enables the researcher to explore the experiences, views and meanings that participants attach to the phenomenon in their natural setting without manipulating any variables, thereby allowing for an in-depth and rich description of the issue under study.',
  mixed:
    'This study will adopt a mixed-methods research design, combining a descriptive survey with exploratory interviews. This design is considered appropriate because it enables the researcher to collect quantitative data from a representative sample while also exploring the views of participants in depth, thereby allowing for both objective statistical testing and a richer understanding of the study variables.',
};

export interface Labeled { label: string; text: string }

export function validityText(t: StudyType, dept: string): Labeled[] {
  const d = dept.trim() || 'the department';
  const quant: Labeled[] = [
    { label: 'Validity of the Instrument', text: `To establish face and content validity, drafts of the research instrument alongside the study's objectives and research questions will be submitted to the project supervisor and two other experts in ${d}. Their corrections and recommendations will be incorporated into the final version of the instrument.` },
    { label: 'Reliability of the Instrument', text: `To ascertain internal consistency reliability, a pilot study will be conducted by administering the validated instrument to 30 respondents outside the main study sample who share similar characteristics. The pilot data will be analyzed using the Cronbach's Alpha reliability coefficient computed with the ${ENGINE}, with a coefficient of 0.70 or higher deemed acceptable for the study.` },
  ];
  const qual: Labeled[] = [
    { label: 'Trustworthiness of the Instrument', text: `To establish credibility, the interview guide alongside the study's objectives and research questions will be submitted to the project supervisor and two other experts in ${d}, and their corrections will be incorporated. Dependability and confirmability will be ensured through a clear record of the research process, while transferability will be supported by a detailed description of the study setting and participants.` },
  ];
  if (t === 'quantitative') return quant;
  if (t === 'qualitative') return qual;
  return [...quant, ...qual];
}

export function collectionText(t: StudyType): string {
  const quant = 'Prior to data collection, an introductory letter will be obtained from the Head of Department to seek institutional permission. Copies of the questionnaire will be administered directly to the sampled respondents by the researcher, assisted by trained research assistants or through a secured online survey link where applicable. Participation will be strictly voluntary, and respondents will be assured of the confidentiality and anonymity of their responses.';
  const qual = 'Prior to data collection, an introductory letter will be obtained from the Head of Department to seek institutional permission. Participants will be interviewed face to face or by telephone using the interview guide, and with their consent the interviews will be audio-recorded and transcribed. Participation will be strictly voluntary, and participants will be assured of the confidentiality and anonymity of their responses.';
  if (t === 'quantitative') return quant;
  if (t === 'qualitative') return qual;
  return `${quant} In addition, selected participants will be interviewed using the interview guide, and with their consent the interviews will be audio-recorded and transcribed.`;
}

export function ethicsText(style: string = 'APA (7th Edition)'): string {
  return `This research will adhere strictly to institutional ethical standards. Informed consent will be obtained from all participants prior to data collection, respondents' identities will remain anonymous, and all cited works will be properly acknowledged in accordance with ${style} referencing guidelines to prevent plagiarism.`;
}

export function analysisText(t: StudyType, tests: string[] = []): string {
  const ok = tests.filter((x) => ENGINE_TESTS.includes(x));
  const list = ok.length ? ok : ['Pearson correlation', 'regression'];
  const names = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0];
  const quant = `Collected data will be coded and cleaned using the ${CLEANING} and then analyzed using the ${ENGINE}. Demographic data and research questions will be answered using descriptive statistics, including frequency counts, simple percentages, means, and standard deviations. The formulated null hypotheses will be tested using inferential statistics, specifically the ${names}, at the 0.05 level of significance.`;
  const qual = `The interview recordings will be transcribed, and the transcripts will be coded and analyzed thematically using the ${ENGINE}. The process will follow the stages of familiarization with the data, initial coding, development and review of themes, and reporting of the findings.`;
  if (t === 'quantitative') return quant;
  if (t === 'qualitative') return qual;
  return `${quant} ${qual}`;
}
