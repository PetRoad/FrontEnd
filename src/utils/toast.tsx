import { useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNetworkState } from "expo-network";
import { T } from "@/components/common/ui";
import { radius, shadow, space } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";

const SHOWN = 2500;
const OFFLINE = "오프라인 상태예요"; // 헤더 제목을 오래 가리지 않게 짧게

let show: ((message: string) => void) | undefined;

// 화면 위에 잠깐 떴다 사라지는 안내. 루트 레이아웃의 ToastHost가 그린다
export function toast(message: string) {
  show?.(message);
}

// 연결이 끊겨 있는 동안은 같은 자리에 오프라인 표시를 띄워 둔다. 토스트가 뜨면 잠깐 그 위에 덮는다
export function ToastHost() {
  const c = useTheme();
  const top = useSafeAreaInsets().top;
  const [message, setMessage] = useState<string>();
  const offline = useNetworkState().isInternetReachable === false;

  useEffect(() => {
    show = setMessage;
    return () => {
      show = undefined;
    };
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(undefined), SHOWN);
    return () => clearTimeout(timer);
  }, [message]);

  const shown = message ?? (offline ? OFFLINE : undefined);
  useEffect(() => {
    if (shown) AccessibilityInfo.announceForAccessibility(shown);
  }, [shown]);

  if (!shown) return null;
  return (
    <Animated.View
      key={shown}
      entering={FadeInUp}
      exiting={FadeOutUp}
      pointerEvents="none"
      style={[s.toast, { top: top + space.sm, backgroundColor: c.textPrimary }, shadow.float]}
    >
      <T v="bodySmall" color={c.surface} center>
        {shown}
      </T>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  toast: { position: "absolute", alignSelf: "center", maxWidth: "90%", borderRadius: radius.pill, paddingVertical: space.md, paddingHorizontal: space.xl },
});
