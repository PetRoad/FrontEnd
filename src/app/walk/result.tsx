import { MapPlate } from '@/components/common/MapPlate';
import {
  BottomBar,
  Btn,
  Field,
  I,
  Page,
  Plate,
  Section,
  Sending,
  Stat,
  T,
} from '@/components/common/ui';
import { PhotoGrid } from '@/components/walk/PhotoGrid';
import { radius, space } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { errorMessage } from '@/services/api';
import { useCourse } from '@/services/course';
import { submit } from '@/services/outbox';
import { useWalkStore } from '@/stores/walkStore';
import type { Walk } from '@/types/walk';
import { confirm } from '@/utils/confirm';
import { follow } from '@/utils/follow';
import { clock, distanceParts, dotDate } from '@/utils/format';
import { toast } from '@/utils/toast';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';

export default function WalkResultScreen() {
  const c = useTheme();
  const walk = useWalkStore((s) => s.current);
  // 오프라인이어도 저장된 것처럼 산책일지로 넘어간다. 목록에 "저장 중"으로 보이다가 연결되면 보낸다(outbox)
  const saving = useMutation({
    mutationFn: (w: Walk) => submit(w),
    onSuccess: (done) => {
      useWalkStore.getState().discard();
      router.dismissAll();
      router.push('/my/walks');
      if (!done) toast('연결되면 자동으로 저장돼요');
    },
    onError: (e) => Alert.alert('기록을 저장하지 못했어요.', errorMessage(e)),
  });
  // 따라 걷기는 걷는 동안처럼 코스가 채워진 모습으로 보여준다
  const course = useCourse(walk?.courseId).data?.route;
  if (!walk) return null;
  // 자유산책만 이름·대표 사진을 정한다. 따라 걷기는 코스 이름 그대로
  const free = !walk.courseId;
  const { edit } = useWalkStore.getState();

  // 저장과 코스 공유 모두 산책일지에 남으니 이름이 있어야 한다
  const named = () =>
    !!walk.title.trim() || (Alert.alert('산책 이름을 정해주세요.'), false);

  const save = () => {
    if (named()) saving.mutate(walk);
  };

  const discard = () =>
    confirm({
      title: '기록을 버릴까요?',
      message: '버린 산책은 되돌릴 수 없어요.',
      ok: '버리기',
      onOk: () => {
        useWalkStore.getState().discard();
        router.dismissAll();
      },
    });

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Page contentStyle={{ paddingBottom: 260 }}>
        <View style={{ gap: space.xs }}>
          <T v="titleLG">오늘도 잘 걸었어요!</T>
          <T v="bodySmall" muted>
            {dotDate(walk.date)} · {walk.title}
          </T>
        </View>

        {/* 거리를 가장 크게, 산책 시간은 아랫줄 맨 앞 */}
        <View style={[s.band, { backgroundColor: c.primary }]}>
          <Stat
            {...distanceParts(walk.distanceKm)}
            label="거리"
            size={56}
            color={c.onPrimary}
          />
          <View style={[s.stats, { borderTopColor: c.onPrimary }]}>
            <Stat
              value={clock(walk.durationSec)}
              label="산책 시간"
              size={28}
              color={c.onPrimary}
            />
            {walk.completion !== undefined && (
              <Stat
                value={String(walk.completion)}
                unit="%"
                label="코스 완주율"
                size={28}
                color={c.onPrimary}
              />
            )}
            <Stat
              value={String(walk.photos.length)}
              unit="장"
              label="사진"
              size={28}
              color={c.onPrimary}
            />
          </View>
        </View>

        {free && (
          <Section title="산책 이름">
            <Field
              value={walk.title}
              onChangeText={(title) => edit({ title })}
              placeholder="성북천 한바퀴"
              maxLength={30}
            />
          </Section>
        )}

        <Section title="걸은 경로">
          <MapPlate
            style={s.map}
            route={course ? undefined : walk.route}
            course={course}
            done={course && follow(course, walk.route ?? []).done}
          />
        </Section>

        <Section
          title={free ? '대표 사진' : '산책 중 찍은 사진'}
          hint={
            free && walk.photos.length
              ? '찍은 사진 중에서 골라요'
              : `${walk.photos.length}장`
          }
        >
          <PhotoGrid
            photos={walk.photos}
            selected={free ? (walk.cover ?? walk.photos[0]) : undefined}
            onPress={free ? (cover) => edit({ cover }) : undefined}
          />
        </Section>
      </Page>

      <BottomBar>
        <Plate title="기록 저장" onPress={save} loading={saving.isPending} />
        {/* 남의 코스를 따라 걸은 기록은 내 코스로 등록하지 않음 (스케치 흐름 그대로 유지) */}
        {!walk.courseId && (
          <Btn
            title="코스로 등록하여 공유"
            icon={I.map}
            onPress={() => named() && router.push('/walk/register')}
          />
        )}
        <Btn tone="plain" title="기록 버리기" onPress={discard} disabled={saving.isPending} />
      </BottomBar>
      <Sending label={saving.isPending ? '기록을 저장하고 있어요' : undefined} />
    </View>
  );
}

const s = StyleSheet.create({
  band: { borderRadius: radius.cardLg, padding: space.xl, gap: space.xl },
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.xxl,
    rowGap: space.md,
    paddingTop: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  map: { height: 200, borderRadius: radius.card },
});
