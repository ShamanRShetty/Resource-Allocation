import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
const files = import.meta.glob('../locales/*.json', { eager: true, import: 'default' });
const resources = Object.fromEntries(
  Object.entries(files).map(([path, translation]) => [
    path.split('/').pop().replace('.json', ''),
    { translation }
  ])
);
i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: navigator.language,
    fallbackLng: 'en',
    keySeparator: false,
    nsSeparator: false,
    interpolation: { escapeValue: false }
  });
export default i18n;
