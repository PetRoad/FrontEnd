import { Empty, I, Page } from "@/components/common/ui";
import { CourseCard } from "@/components/course/CourseCard";
import { space } from "@/constants/theme";
import { errorMessage } from "@/services/api";
import { useMyCourses, type NewCourse } from "@/services/course";
import { retry, usePending } from "@/services/outbox";
import { useUserStore } from "@/stores/userStore";
import type { Course } from "@/types/course";
import type { Dog } from "@/types/dog";
import type { Walk } from "@/types/walk";
import { ageFromBirth } from "@/utils/format";

// 아직 서버에 못 간 코스를 카드 모양으로. 견종·나이는 서버가 내 반려견에서 채우므로 여기서도 내 반려견으로
const toCourse = (walk: Walk, c: NewCourse, dog: Dog | null): Course => ({
  id: walk.id,
  name: c.name,
  cover: c.cover,
  likes: 0,
  liked: false,
  distanceKm: walk.distanceKm,
  difficulty: c.difficulty,
  tags: c.tags,
  breed: dog?.breed,
  dogAge: dog ? ageFromBirth(dog.birth) : undefined,
});

export default function MyCoursesScreen() {
  const { data: list, error } = useMyCourses();
  const dog = useUserStore((s) => s.dog);
  // 코스를 올리기 전인 일만. 코스만 올라가고 산책일지가 남았으면 서버 목록에 이미 있다
  const pending = usePending((s) => s.jobs).filter((j) => j.course && !j.courseDone);

  return (
    <Page contentStyle={{ gap: space.md }}>
      {error && !pending.length && <Empty icon={I.map} title="코스를 불러오지 못했어요" body={errorMessage(error)} />}
      {list?.length === 0 && !pending.length && (
        <Empty icon={I.map} title="아직 만든 코스가 없어요" body="산책을 마치고 '코스로 등록하여 공유'를 누르면 여기에 모여요." />
      )}
      {pending.map(
        (j) =>
          j.course && (
            <CourseCard
              key={j.walk.id}
              course={toCourse(j.walk, j.course, dog)}
              status={j.error ? "등록 실패" : "등록 중"}
              onPress={j.error ? () => retry(j) : undefined}
            />
          ),
      )}
      {list?.map((c) => (
        <CourseCard key={c.id} course={c} />
      ))}
    </Page>
  );
}
