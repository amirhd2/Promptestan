import imgAlpineViaduct from '../assets/images/prompt_alpine_viaduct_1797068825378.jpg';
import imgBauhausPrint from '../assets/images/prompt_bauhaus_print_1797068824685.jpg';
import imgBrutalistArch from '../assets/images/prompt_brutalist_arch_1797068823288.jpg';
import imgCeramicStudio from '../assets/images/prompt_ceramic_studio_1797068825090.jpg';
import imgEditorialPortrait from '../assets/images/prompt_editorial_portrait_1797068823443.jpg';
import imgGlassConservatory from '../assets/images/prompt_glass_conservatory_1797068824622.jpg';
import { Category, PromptItem } from '../types';

const now = Date.now();

export const SEED_CATEGORIES: Category[] = [
  {
    id: 'cat-portrait',
    name: 'پرتره و مد',
    order: 0,
    createdAt: now - 40000,
  },
  {
    id: 'cat-architecture',
    name: 'معماری و فضا',
    order: 1,
    createdAt: now - 30000,
  },
  {
    id: 'cat-product',
    name: 'عکاسی محصول',
    order: 2,
    createdAt: now - 20000,
  },
  {
    id: 'cat-graphic',
    name: 'هنر و گرافیک',
    order: 3,
    createdAt: now - 10000,
  },
];

export const SEED_PROMPTS: PromptItem[] = [
  {
    id: 'prompt-1',
    title: 'پرتره مستند کنار پنجره آفتابی',
    prompt:
      'High-contrast documentary editorial portrait of a person wearing a structured wool coat near a sunlit tall window, dramatic natural window shadows across the face, rich organic fabric textures, muted warm film color grading, Leica 35mm aesthetic, crisp focus.',
    categoryId: 'cat-portrait',
    imageDataUrl: imgEditorialPortrait,
    aspectRatio: 0.75,
    createdAt: now - 6000,
    updatedAt: now - 6000,
  },
  {
    id: 'prompt-2',
    title: 'معماری بتنی بروتالیست در ساعت طلایی',
    prompt:
      'Minimalist brutalist concrete museum pavilion overlooking calm reflective water, golden hour natural illumination casting long geometric architectural shadows, travertine stone steps, atmospheric depth, architectural photography grade.',
    categoryId: 'cat-architecture',
    imageDataUrl: imgBrutalistArch,
    aspectRatio: 1.333,
    createdAt: now - 5000,
    updatedAt: now - 5000,
  },
  {
    id: 'prompt-3',
    title: 'ست قوری سرامیکی روی سنگ تراورتن',
    prompt:
      'Studio product photography of a matte stoneware ceramic teapot and two small cups on a clean neutral travertine surface, soft diffused side lighting, shallow depth of field, delicate organic glaze texture, minimalist gallery aesthetic.',
    categoryId: 'cat-product',
    imageDataUrl: imgCeramicStudio,
    aspectRatio: 1,
    createdAt: now - 4000,
    updatedAt: now - 4000,
  },
  {
    id: 'prompt-4',
    title: 'گلخانه ویکتوریایی در گرگ‌ومیش',
    prompt:
      'Atmospheric architectural interior of a Victorian iron and glass botanical conservatory at blue hour twilight, lush exotic ferns and mist, warm amber lanterns glowing softly inside, cinematic depth, high detail editorial photography.',
    categoryId: 'cat-architecture',
    imageDataUrl: imgGlassConservatory,
    aspectRatio: 0.75,
    createdAt: now - 3000,
    updatedAt: now - 3000,
  },
  {
    id: 'prompt-5',
    title: 'قطار کلاسیک بر فراز پل سنگی آلپ',
    prompt:
      'Cinematic wide-angle landscape photograph of a vintage dark green train crossing a tall stone arch viaduct in misty alpine mountains at dawn, soft morning fog in the valley, warm sunrise light piercing clouds, Kodak Portra aesthetic.',
    categoryId: 'cat-architecture',
    imageDataUrl: imgAlpineViaduct,
    aspectRatio: 1.778,
    createdAt: now - 2000,
    updatedAt: now - 2000,
  },
  {
    id: 'prompt-6',
    title: 'پوستر هندسی باوهاوس روی کاغذ بافت‌دار',
    prompt:
      'Swiss modernist geometric art print on textured warm cotton archival paper, bold Bauhaus composition with deep cobalt blue circle, burnt ochre arch, and charcoal black lines, soft natural gallery lighting, crisp paper grain.',
    categoryId: 'cat-graphic',
    imageDataUrl: imgBauhausPrint,
    aspectRatio: 0.75,
    createdAt: now - 1000,
    updatedAt: now - 1000,
  },
];
