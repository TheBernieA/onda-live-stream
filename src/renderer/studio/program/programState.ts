import { z } from 'zod';
import { SceneBackgroundSchema } from '../backgrounds/sceneBackground';
import { CoverSettingsSchema } from '../cover/cover';
import { SceneItemSchema } from '../scenes/sceneItems';
import { MixerSchema } from '../state/mixer';
import { LogoSchema } from '../state/studio';

/**
 * What the studio tells the stream window, in parts (each sent when it changes): what Live
 * shows, the cover, the background track and the mixer. The stream window draws and mixes
 * exactly this, so the stream is what Live shows and the mixer sets.
 */
export const ProgramPartSchema = z.discriminatedUnion('part', [
  z.object({
    part: z.literal('live'),
    /** Live's scene, as sent (or as it is, outside studio mode). */
    live: z.object({
      sceneId: z.string().max(64),
      items: z.array(SceneItemSchema).max(100),
      background: SceneBackgroundSchema.nullable(),
      take: z.number().int().min(0),
    }),
    /** The logo's place and look; its picture comes in its own part (it can be 2 MB). */
    logo: LogoSchema.omit({ src: true }),
    /** A scene coming in fades over this long (0 = cut). */
    fadeMs: z.number().int().min(0).max(3000),
  }),
  z.object({ part: z.literal('logoImage'), src: LogoSchema.shape.src }),
  z.object({
    part: z.literal('cover'),
    settings: CoverSettingsSchema,
    on: z.boolean(),
    endsAt: z.number().nullable(),
  }),
  z.object({
    part: z.literal('player'),
    mediaId: z.string().max(64).nullable(),
    playing: z.boolean(),
    position: z.number().min(0),
    at: z.number(),
    loop: z.boolean(),
    volume: z.number().min(0).max(1),
  }),
  z.object({
    part: z.literal('playback'),
    /** Where each video going out is, by item id (media/playback.ts). */
    items: z.record(
      z.string().max(64),
      z.object({ playing: z.boolean(), position: z.number().min(0), at: z.number() }),
    ),
  }),
  z.object({ part: z.literal('mixer'), mixer: MixerSchema }),
  z.object({
    part: z.literal('views'),
    /** Follow me's framing of each followed camera, by device id (absent: the whole picture). */
    views: z.record(
      z.string().max(300),
      z.object({
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        zoom: z.number().min(1).max(8),
      }),
    ),
  }),
]);
export type ProgramPart = z.infer<typeof ProgramPartSchema>;
