/** The looks, by name. `blueprint` is the game's own look and the default. */
import {blueprint} from './blueprint.ts';
import {cartoon} from './cartoon.ts';
import {diorama} from './diorama.ts';
import {lit3d} from './lit3d.ts';
import {daylight, golden} from './natural.ts';
import type {Look, LookName} from './types.ts';

export const LOOKS: Partial<Record<LookName, Look>> = {blueprint, daylight, golden, diorama, cartoon, lit3d};

/** The look a name asks for, or blueprint. */
export const lookByName = (name: string | null | undefined): Look => LOOKS[name as LookName] ?? blueprint;
