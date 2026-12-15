"use client";

import { useParams } from "next/navigation";
import { QuestDraftForm } from "@/components/quest-draft-form";

export default function EditQuestPage() {
  const params = useParams<{ id: string }>();
  return <QuestDraftForm questId={params.id} />;
}
