export const environment = {
  production: false,
  apiUrl: '/api',                    // относительный — идёт через proxy
  // Временная заглушка до появления JWT: «кто я» для сбора payload'ов.
  // Переключение пользователя — только здесь + перезапуск dev-server.
  devUserId: '11111111-1111-1111-1111-111111111111',
} as const;
