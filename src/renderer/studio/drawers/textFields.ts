import { type TextSceneItem } from '../scenes/sceneItems';
import { styleOf, type TextStyle } from '../state/textStyles';
import { TEMPLATES, type TextTemplateId } from '../text/templates';
import { type TextLike } from '../text/TextGraphic';

export type Fields = TextLike & Pick<TextSceneItem, 'motion'>;

export const fromTemplate = (template: TextTemplateId, style?: TextStyle): Fields => ({
  template,
  title: TEMPLATES[template].defaults.title,
  subtitle: TEMPLATES[template].defaults.subtitle,
  accent: '',
  speed: 1,
  font: '',
  motion: TEMPLATES[template].motion,
  color: '',
  align: 'center',
  weight: 'bold',
  look: 'shadow',
  ...(style ? styleOf(style) : {}),
});
