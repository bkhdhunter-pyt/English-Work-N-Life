import LessonView from "./LessonView";

export default async function LessonPage({ params }: PageProps<"/lesson/[id]">) {
  const { id } = await params;
  const lessonId = decodeURIComponent(id);
  return <LessonView key={lessonId} id={lessonId} />;
}
