import { configureStore } from "@reduxjs/toolkit";

import { blogApi } from "@/lib/api/blog-api";

export function makeStore() {
  return configureStore({
    reducer: { [blogApi.reducerPath]: blogApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(blogApi.middleware),
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
