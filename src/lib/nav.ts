import { router } from 'expo-router';

/** Go back, or home if this screen was opened directly (deep link, reload). */
export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
