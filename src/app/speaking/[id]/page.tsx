import ChatView from "./ChatView";

export default async function SpeakingSessionPage({ params }: PageProps<"/speaking/[id]">) {
  const { id } = await params;
  return <ChatView scenarioId={decodeURIComponent(id)} />;
}
