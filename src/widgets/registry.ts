import { z } from 'zod';
import { harmonographProps } from './harmonograph/props';
import { textTransitionProps } from './text-transition/props';

export type WidgetModule<P> = {
  mount: (el: HTMLElement, props: P) => () => void;
};

export type WidgetEntry<S extends z.ZodType> = {
  load: () => Promise<WidgetModule<z.output<S>>>;
  props: S;
  description: string;
};

function define<S extends z.ZodType>(entry: WidgetEntry<S>): WidgetEntry<S> {
  return entry;
}

/** Single source of truth for widgets: name -> loader, props schema, description. */
export const registry = {
  harmonograph: define({
    load: () => import('./harmonograph'),
    props: harmonographProps,
    description: 'Animated harmonograph drawn by damped pendulums, sized to its container.',
  }),
  'text-transition': define({
    load: () => import('./text-transition'),
    props: textTransitionProps,
    description: 'Cycles through a list of words, animating each letter in.',
  }),
};

export type WidgetName = keyof typeof registry;
export const widgetNames = Object.keys(registry) as WidgetName[];
