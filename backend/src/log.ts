import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: ["req.headers.authorization", "req.headers.cookie", "res.headers['set-cookie']"],
    remove: true,
  },
});

export function logPayment(fields: { paymentId?: string | null; questId?: string; submissionId?: string; status: string }) {
  logger.info(
    {
      paymentId: fields.paymentId ?? undefined,
      questId: fields.questId,
      submissionId: fields.submissionId,
      status: fields.status,
    },
    "payment transition",
  );
}
