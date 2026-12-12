/* Generated from contracts/studio-messages.json by scripts/gen-studio-messages.mjs — do not edit by hand. */

/** Every message the shell sends to a module frame, by type: its fields and the frames that take it. */
export interface ShellMessages {
  /** the frame was shown or hidden; hidden frames pause their work (the API frame turns it into document.hidden) */
  'studio:visibility': { to: 'api' | 'draw'; fields: { visible: boolean } };
  /** api: studio | studio-ink; draw: paper | dark */
  'studio:theme': { to: 'api' | 'draw'; fields: { theme: string } };
  /** en | vi */
  'studio:lang': { to: 'api' | 'draw'; fields: { lang: string } };
  /** a command palette action run in the frame */
  'studio:command': { to: 'api' | 'draw'; fields: { id: string } };
  /** show this module's admin panel, at a section */
  'studio:admin': { to: 'api' | 'draw'; fields: { section: string } };
  /** the shell left the admin page */
  'studio:admin-close': { to: 'api' | 'draw'; fields: { } };
  'studio:open-request': { to: 'api'; fields: { id: string } };
  'studio:open-collection': { to: 'api'; fields: { id: string } };
  'studio:open-project': { to: 'draw'; fields: { id: string } };
  'studio:new-project': { to: 'draw'; fields: { template: string } };
  'studio:list-projects': { to: 'draw'; fields: { }; reply: 'studio:projects' };
  /** collections that have a drawn map (the API frame shows the map button) */
  'studio:maps': { to: 'api'; fields: { collectionIds: unknown[] } };
  'studio:focus-request': { to: 'draw'; fields: { diagramId?: string; collectionId: string; requestId: string } };
  'studio:draw-collection': { to: 'draw'; fields: { collection: object }; reply: 'studio:drawn' };
  'studio:refresh-map': { to: 'draw'; fields: { diagramId?: string; collection?: object; results?: object; samples?: object }; reply: 'studio:refreshed' };
  'studio:run-collection': { to: 'api'; fields: { id: string }; reply: 'studio:run-started' };
  'studio:run-progress': { to: 'draw'; fields: { collectionId: string; results: object; progress: object } };
  'studio:run-done': { to: 'draw'; fields: { collectionId: string; progress?: object } };
}

export type StudioApp = 'api' | 'draw';
/** the message types a frame takes from the shell */
export type MessageFor<A extends StudioApp> = { [K in keyof ShellMessages]: A extends ShellMessages[K]['to'] ? K : never }[keyof ShellMessages];
/** one message, as sent (reqId is added by ask())*/
export type ShellMessage<K extends keyof ShellMessages> = { type: K } & ShellMessages[K]['fields'];
