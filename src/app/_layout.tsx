import { useEffect, useState } from "react";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import QueryProvider from "@/providers/QueryProvider";
import "@/services/track"; // 백그라운드 위치 작업은 앱을 불러올 때 등록해야 한다
import { font } from "@/constants/theme";
import { useStackOptions } from "@/hooks/useTheme";
import { restore } from "@/services/auth";
import { useUserStore } from "@/stores/userStore";
import { ConfirmHost } from "@/utils/confirm";
import { ToastHost } from "@/utils/toast";
import "@/services/outbox"; // 로그인되면 남은 저장·공유를 이어서 보낸다. 자동 로그인(restore)보다 먼저 불러와야 한다
import "@/services/updates"; // 새 업데이트를 확인해 바로 적용

SplashScreen.preventAutoHideAsync();

// 자동 로그인은 폰트와 함께 앱을 켜자마자 시작한다. 서버가 느려도 5초 넘게 스플래시에 묶이지 않게 하고,
// 그 뒤에 복원이 끝나면 onboarded가 바뀌어 guard가 알아서 산책 홈으로 보낸다
const restoring = Promise.race([restore().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);

// 걷는 중 기록이 날아가지 않도록 스와이프 뒤로가기를 막는 화면
const guarded = { gestureEnabled: false, headerBackVisible: false };

export default function RootLayout() {
  const onboarded = useUserStore((s) => s.onboarded);
  const [restored, setRestored] = useState(false);
  const stackOptions = useStackOptions();
  // Expo Go는 config plugin으로 폰트를 넣을 수 없어 실행 중에 불러온다
  const [loaded, error] = useFonts({
    [font.regular]: require("@/assets/fonts/Pretendard-Regular.otf"),
    [font.medium]: require("@/assets/fonts/Pretendard-Medium.otf"),
    [font.semibold]: require("@/assets/fonts/Pretendard-SemiBold.otf"),
    [font.bold]: require("@/assets/fonts/Pretendard-Bold.otf"),
  });

  useEffect(() => {
    restoring.then(() => setRestored(true));
  }, []);

  const ready = (loaded || !!error) && restored;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={stackOptions}>
          <Stack.Protected guard={!onboarded}>
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          </Stack.Protected>
          {/* 로그아웃·세션 만료로 guard가 꺼지면 로그인으로. 없으면 (auth) 그룹 첫 자리 "/"로 가는데 거기엔 화면이 없다 */}
          <Stack.Protected guard={onboarded} redirectTo="/login">
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "산책" }} />
            <Stack.Screen name="course/[id]" options={{ title: "코스" }} />
            <Stack.Screen name="walk/active" options={{ headerShown: false, ...guarded }} />
            <Stack.Screen name="walk/follow" options={{ headerShown: false, ...guarded }} />
            <Stack.Screen name="walk/result" options={{ title: "산책 결과", ...guarded }} />
            <Stack.Screen name="walk/register" options={{ title: "코스 등록" }} />
            <Stack.Screen name="my/dog" options={{ title: "반려견 프로필" }} />
            <Stack.Screen name="my/walks" options={{ title: "산책일지" }} />
            <Stack.Screen name="my/walk/[id]" options={{ title: "산책일지" }} />
            <Stack.Screen name="my/album" options={{ title: "산책 앨범" }} />
            <Stack.Screen name="my/courses" options={{ title: "내가 만든 코스" }} />
            <Stack.Screen name="my/likes" options={{ title: "좋아요한 코스" }} />
          </Stack.Protected>
        </Stack>
        <ConfirmHost />
        <ToastHost />
      </QueryProvider>
    </GestureHandlerRootView>
  );
}
