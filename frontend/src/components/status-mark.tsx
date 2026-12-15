import { submissionMark, type SubStatus } from "@piprobe/shared";

export function StatusMark({ status }: { status: SubStatus }) {
  const mark = submissionMark(status);
  return <span className={`mark mark-${mark.tone}`}>{mark.label}</span>;
}
