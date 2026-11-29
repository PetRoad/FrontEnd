import { Directory, File, Paths } from "expo-file-system";
import * as Network from "expo-network";
import { router } from "expo-router";
import { create } from "zustand";
import { ApiError, errorMessage, isOffline } from "@/services/api";
import { createCourse, type NewCourse } from "@/services/course";
import { saveWalk } from "@/services/walk";
import { useUserStore } from "@/stores/userStore";
import { useWalkStore } from "@/stores/walkStore";
import type { Walk } from "@/types/walk";
import { toast } from "@/utils/toast";

// 산책 저장과 코스 공유. 오프라인이어도 화면은 저장된 것처럼 넘어가고, 실제로는 기기에 남겨 두었다가 연결되면 보낸다.
// 아직 못 보낸 일은 산책일지·내가 만든 코스 목록에 "저장 중"으로 보인다(usePending).
// 앱이 꺼져도 다음에 같은 계정으로 들어오면 이어서 보낸다(resume). 산책 하나 = 문서 폴더의 outbox/<산책 id>/ (job.json + 사진)
// error: 서버가 거절했다. 목록에서 눌러 결과 화면에서 다시 저장한다(retry)
export type Job = { email: string; walk: Walk; course?: NewCourse; courseDone?: boolean; error?: string };

const WAIT = 10_000; // 연결돼 있을 때 화면이 기다리는 시간. 연결이 느려 넘기면 오프라인처럼 넘어간다
const RETRY = 5_000;
const running = new Set<string>();

// 보내는 중에 앱을 다시 불러오면(업데이트) 코스가 두 번 올라갈 수 있다
export const sending = () => running.size > 0;

export const usePending = create<{ jobs: Job[] }>()(() => ({ jobs: [] }));
const track = (job: Job) => usePending.setState((s) => ({ jobs: [{ ...job }, ...s.jobs.filter((j) => j.walk.id !== job.walk.id)] }));
const untrack = (job: Job) => usePending.setState((s) => ({ jobs: s.jobs.filter((j) => j.walk.id !== job.walk.id) }));

const outbox = () => new Directory(Paths.document, "outbox");
const jobFile = (dir: Directory) => new File(dir, "job.json");

// 웹은 파일 시스템이 없고, 기기 저장 공간이 모자랄 수도 있다. 못 남기면 메모리로만 보낸다
function attempt(fn: () => void) {
  try {
    fn();
  } catch (e) {
    console.warn(e);
  }
}

const write = (dir: Directory, job: Job) =>
  attempt(() => {
    const f = jobFile(dir);
    f.create({ overwrite: true });
    f.writeSync(JSON.stringify(job));
  });

const remove = (dir: Directory) => attempt(() => dir.exists && dir.delete());

// 찍은 사진은 OS가 지울 수 있는 캐시 폴더에 있다. 산책 폴더로 복사하고 그 주소로 보낸다
async function enqueue(walk: Walk, course?: NewCourse) {
  const job: Job = { email: useUserStore.getState().email, walk, course };
  const dir = new Directory(outbox(), walk.id);
  try {
    dir.create({ intermediates: true, idempotent: true });
    const moved = new Map<string, string>();
    await Promise.all(
      walk.photos.map(async (uri, i) => {
        if (uri.startsWith(dir.uri)) return moved.set(uri, uri); // 실패해서 다시 저장하는 기록
        const from = new File(uri);
        const to = new File(dir, `${i}-${from.name}`);
        if (!to.exists) await from.copy(to);
        moved.set(uri, to.uri);
      }),
    );
    const at = (uri?: string) => (uri ? moved.get(uri) : undefined);
    job.walk = { ...walk, photos: walk.photos.map((p) => moved.get(p) ?? p), cover: at(walk.cover) };
    if (course) job.course = { ...course, cover: at(course.cover) };
    write(dir, job);
  } catch (e) {
    console.warn(e);
  }
  return { dir, job };
}

// 연결이 돌아왔다는 신호가 오면 바로, 아니면 5초 뒤에 다시 보낸다. 신호가 늦거나 틀릴 때가 있다
const nextTry = () =>
  new Promise<void>((resolve) => {
    const go = () => {
      sub.remove();
      clearTimeout(timer);
      resolve();
    };
    const sub = Network.addNetworkStateListener((s) => s.isInternetReachable && go());
    const timer = setTimeout(go, RETRY);
  });

// 연결 문제면 끝없이 다시 보낸다. 서버가 거절하면 던진다
// 코스를 올린 뒤 산책일지만 실패하면 다시 보낼 때 코스는 또 올리지 않는다(courseDone)
async function send(dir: Directory, job: Job, onCourse?: () => void) {
  running.add(job.walk.id);
  track(job);
  try {
    for (;;) {
      try {
        if (job.course && !job.courseDone) {
          await createCourse(job.walk, job.course);
          job.courseDone = true;
          onCourse?.();
          write(dir, job);
          track(job);
        }
        await saveWalk(job.walk);
        remove(dir);
        return;
      } catch (e) {
        if (!isOffline(e)) throw e;
        await nextTry();
      }
    }
  } finally {
    running.delete(job.walk.id);
    untrack(job);
  }
}

// 저장·공유 버튼. 바로 보내져서 끝나면 true.
// 오프라인이거나 10초 안에 못 끝나면 false: 화면은 저장된 것처럼 넘어가고, 목록에 "저장 중"으로 보이다가 연결되면 보낸다
// 그 전에 서버가 거절하면 던진다. 화면에 그대로 머물러 다시 누를 수 있다
export async function submit(walk: Walk, course?: NewCourse, onCourse?: () => void) {
  const { dir, job } = await enqueue(walk, course);
  let late = false;
  const sent = send(dir, job, onCourse);
  sent.then(
    () => late && done(job),
    (e) => late && failed(dir, job, e),
  );
  const offline = (await Network.getNetworkStateAsync().catch(() => null))?.isInternetReachable === false;
  const timeout = new Promise<false>((r) =>
    setTimeout(
      () => {
        late = true;
        r(false);
      },
      offline ? 0 : WAIT,
    ),
  );
  try {
    return await Promise.race([sent.then(() => true), timeout]);
  } catch (e) {
    remove(dir);
    throw e;
  }
}

// 보이지 않게 끝났으니 짧게 알린다. 목록의 "저장 중" 표시도 함께 사라진다
const done = (job: Job) => toast(job.course ? "코스를 공유했어요" : "산책 기록을 저장했어요");

function failed(dir: Directory, job: Job, e: unknown) {
  // 세션이 끝났다. 같은 계정으로 다시 들어오면 이어서 보낸다
  if (e instanceof ApiError && e.status === 401) return;
  job.error = errorMessage(e);
  write(dir, job);
  track(job);
  toast(job.course && !job.courseDone ? "코스를 공유하지 못했어요" : "산책 기록을 저장하지 못했어요");
}

// 서버가 거절한 기록을 결과 화면으로 되돌려 다시 저장하게 한다. 사진은 산책 폴더에 있는 그대로 쓴다
// ponytail: 결과 화면에서 기록을 버리면 산책 폴더의 사진이 남는다. 쌓이면 resume에서 job.json 없는 폴더를 지우도록
export function retry(job: Job) {
  if (useWalkStore.getState().current) return toast("진행 중인 산책을 먼저 마쳐 주세요");
  attempt(() => jobFile(new Directory(outbox(), job.walk.id)).delete());
  untrack(job);
  useWalkStore.setState({ current: job.walk });
  router.push("/walk/result"); // 코스 공유는 결과 화면의 "코스로 등록하여 공유"로 다시
}

// 앱을 켜거나 다시 로그인하면 남은 일을 이어서 보낸다. 다른 계정의 일은 그 계정으로 들어올 때까지 둔다
function resume() {
  const { email } = useUserStore.getState();
  let dirs: (Directory | File)[] = [];
  attempt(() => {
    if (outbox().exists) dirs = outbox().list();
  });
  for (const dir of dirs) {
    if (!(dir instanceof Directory)) continue;
    attempt(() => {
      const f = jobFile(dir);
      if (!f.exists) return;
      const job: Job = JSON.parse(f.textSync());
      if (job.email !== email || running.has(job.walk.id)) return;
      if (job.error) track(job);
      else send(dir, job).then(() => done(job), (e) => failed(dir, job, e));
    });
  }
}

useUserStore.subscribe((s, prev) => {
  if (s.onboarded && !prev.onboarded) resume();
  if (!s.onboarded && prev.onboarded) usePending.setState({ jobs: [] }); // 다른 계정에 앞 계정의 일이 보이지 않게
});
