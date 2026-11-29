import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as Network from "expo-network";
import { PropsWithChildren } from "react";

// 오프라인이면 목록을 다시 받으려다 오류를 내지 않고, 받아 둔 것을 그대로 보여준다. 연결되면 알아서 다시 받는다
// 웹 정적 렌더링(서버)에는 window가 없어 연결 상태를 들을 수 없다
if (typeof window !== "undefined") {
  onlineManager.setEventListener((setOnline) => {
    const sub = Network.addNetworkStateListener((s) => setOnline(s.isInternetReachable !== false));
    return () => sub.remove();
  });
}

// 버튼 동작(mutation)은 오프라인이어도 바로 실행한다. 멈춰 두면 저장 버튼이 끝없이 돌기만 한다. 연결 문제는 각 동작이 알린다
export const queryClient = new QueryClient({ defaultOptions: { mutations: { networkMode: "always" } } });

export default function QueryProvider({ children }: PropsWithChildren) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
