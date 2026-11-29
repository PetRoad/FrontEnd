import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Empty, Group, I, Num, Page, PhotoTile, Row, T, Tag } from "@/components/common/ui";
import { radius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { errorMessage } from "@/services/api";
import { retry, usePending } from "@/services/outbox";
import { useWalks } from "@/services/walk";
import type { Walk } from "@/types/walk";
import { distance, dotDate } from "@/utils/format";

export default function WalksScreen() {
  const { data: walks, error } = useWalks();
  // 아직 서버에 못 간 기록. 맨 위에 "저장 중"으로 보이다가 보내지면 서버 목록으로 바뀐다
  const pending = usePending((s) => s.jobs);

  if (error && !pending.length) {
    return (
      <Page>
        <Empty icon={I.log} title="산책일지를 불러오지 못했어요" body={errorMessage(error)} />
      </Page>
    );
  }
  if (!walks && !pending.length) return <Page />;

  return (
    <Page>
      {!walks?.length && !pending.length ? (
        <Empty icon={I.log} title="아직 저장한 산책이 없어요" body="산책을 마치고 기록을 저장하면 여기에 쌓여요." />
      ) : (
        <Group>
          {pending.map((j) => (
            <WalkRow
              key={j.walk.id}
              walk={j.walk}
              status={j.error ? "저장 실패" : "저장 중"}
              onPress={j.error ? () => retry(j) : undefined}
            />
          ))}
          {walks?.map((w) => (
            <WalkRow key={w.id} walk={w} onPress={() => router.push({ pathname: "/my/walk/[id]", params: { id: w.id } })} />
          ))}
        </Group>
      )}
    </Page>
  );
}

// status: 아직 서버에 못 간 기록. 저장 실패는 눌러서 결과 화면에서 다시 저장한다
function WalkRow({ walk: w, status, onPress }: { walk: Walk; status?: string; onPress?: () => void }) {
  const c = useTheme();
  return (
    <Row
      left={<PhotoTile icon={w.photos.length ? I.photo : I.walk} label={w.cover ?? w.photos[0]} style={s.thumb} />}
      title={
        <View style={{ gap: 2 }}>
          <View style={s.date}>
            <Num size={16}>{dotDate(w.date)}</Num>
            {status && <Tag label={status} />}
          </View>
          <T v="bodySmall" muted numberOfLines={1}>
            {w.title}
          </T>
        </View>
      }
      detail={
        <View style={s.detail}>
          <Num size={16} bold>
            {distance(w.distanceKm)}
          </Num>
          <Num size={13} color={c.textSecondary}>
            {Math.round(w.durationSec / 60)}분
          </Num>
        </View>
      }
      onPress={onPress}
    />
  );
}

const s = StyleSheet.create({
  thumb: { width: 52, height: 52, borderRadius: radius.thumb, padding: 0 },
  date: { flexDirection: "row", alignItems: "center", gap: 6 },
  detail: { alignItems: "flex-end", gap: 2 },
});
