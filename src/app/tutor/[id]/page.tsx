import TutorChatView from "./TutorChatView";

export default async function TutorSessionPage({ params }: PageProps<"/tutor/[id]">) {
  const { id } = await params;
  return <TutorChatView key={id} sessionId={decodeURIComponent(id)} />;
}
