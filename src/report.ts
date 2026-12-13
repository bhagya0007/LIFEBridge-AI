// Public reporting API combining multi-source brief aggregation and localized narratives.
export {
  areInjuryClaimsCoveringGates,
  cities,
  combine,
  empty,
  flags,
  labels,
  lists,
  localBrief,
  localFacts,
  recommended,
  resources,
  texts,
  types,
  type AnalysisOutcome,
  type Attachment,
  type Brief,
  type Fact,
  type InjuryClaim,
  type Kind,
  type Role,
  type SourceMeta,
} from './combine.ts'

export {
  followUpQuestion,
  followUpQuestions,
  missingDetails,
  summary,
  title,
  urgencyReason,
  warning,
} from './narrative.ts'

export { actionPlan, draft, evidenceItems } from './drafts.ts'
