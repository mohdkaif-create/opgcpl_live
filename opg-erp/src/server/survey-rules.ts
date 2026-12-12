/**
 * A meter may be surveyed once per campaign. A second attempt is refused outright rather than
 * saved and flagged, because a flagged duplicate still sits in the list and someone has to
 * decide about it later. The only way past is a deliberate override with a reason, which
 * supersedes the earlier record instead of standing beside it.
 */
export type RepeatCheck = { message: string; errors: Record<string, string> } | null;

export function checkRepeatSurvey(opts: {
  dup: { srn: number; surveyorEmail: string | null } | null;
  override: boolean;
  reason: string;
  subject: string;      // "Meter 2412600" or "This phone and address"
  field: string;        // which form field to mark
}): RepeatCheck {
  const { dup, override, reason, subject, field } = opts;
  if (!dup) return null;
  if (!override) {
    return {
      message: `${subject} is already surveyed in this campaign — SRN ${dup.srn} by ${dup.surveyorEmail ?? "upload"}. A second survey is not saved. To replace it, tick Override and write the reason.`,
      errors: { [field]: `Already surveyed — SRN ${dup.srn}` },
    };
  }
  if (reason.trim().length < 5) {
    return { message: "A reason is required to override", errors: { overrideReason: "Write the reason" } };
  }
  return null;
}
