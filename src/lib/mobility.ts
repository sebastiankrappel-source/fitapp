// Mobility- und Dehn-Routinen. Jede Übung mit Dauer, Seitenwechsel und kurzer Anleitung.

export type MobilityMove = { name: string; secs: number; sides?: boolean; how: string; icon: string };
export type Routine = { id: string; name: string; for: string; text: string; moves: MobilityMove[] };

const m = (name: string, secs: number, how: string, icon: string, sides = false): MobilityMove => ({ name, secs, how, icon, sides });

export const ROUTINES: Routine[] = [
  {
    id: 'nach-lauf', name: 'Nach dem Laufen', for: 'run', text: 'Waden, Oberschenkel, Hüfte. Etwa 7 Minuten.',
    moves: [
      m('Wadendehnung an der Wand', 40, 'Hände an die Wand, ein Bein lang nach hinten, Ferse in den Boden drücken.', '🦵', true),
      m('Oberschenkel vorne', 40, 'Im Stand die Ferse zum Po ziehen, Knie zeigen nach unten, Bauch fest.', '🧍', true),
      m('Oberschenkel hinten', 40, 'Ferse vorne aufsetzen, Fußspitze hoch, mit geradem Rücken nach vorne beugen.', '🙇', true),
      m('Hüftbeuger im Ausfallschritt', 45, 'Hinteres Knie am Boden, Hüfte langsam nach vorne schieben, Oberkörper aufrecht.', '🧎', true),
      m('Taube', 45, 'Vorderes Bein angewinkelt vor dem Körper, hinteres Bein lang. Ruhig atmen.', '🕊️', true),
      m('Kind-Haltung', 45, 'Auf die Fersen setzen, Arme lang nach vorne, Stirn ablegen.', '🙏'),
    ],
  },
  {
    id: 'nach-rad', name: 'Nach dem Radfahren', for: 'ride', text: 'Hüfte, Rücken, Nacken. Etwa 6 Minuten.',
    moves: [
      m('Hüftbeuger im Ausfallschritt', 45, 'Hinteres Knie am Boden, Hüfte nach vorne schieben.', '🧎', true),
      m('Brust öffnen an der Wand', 40, 'Unterarm an die Wand, Oberkörper langsam wegdrehen.', '🚪', true),
      m('Katze-Kuh', 45, 'Im Vierfüßlerstand abwechselnd Rücken rund machen und durchhängen lassen.', '🐈'),
      m('Gesäß im Liegen (Figur 4)', 45, 'Rückenlage, Knöchel aufs andere Knie, Bein zur Brust ziehen.', '🧘', true),
      m('Nacken seitlich', 30, 'Ohr Richtung Schulter neigen, gegenüberliegende Schulter tief.', '🙆', true),
    ],
  },
  {
    id: 'nach-kraft', name: 'Nach dem Krafttraining', for: 'strength', text: 'Brust, Schultern, Rücken, Beine. Etwa 7 Minuten.',
    moves: [
      m('Brust öffnen an der Wand', 40, 'Unterarm an die Wand, Oberkörper langsam wegdrehen.', '🚪', true),
      m('Trizeps über Kopf', 30, 'Arm hinter den Kopf, Ellbogen sanft mit der anderen Hand ziehen.', '💪', true),
      m('Lat-Dehnung', 40, 'Hände an einer Stange oder Bank, Hüfte nach hinten schieben, Kopf zwischen die Arme.', '🙇'),
      m('Tiefe Hocke', 45, 'Füße schulterbreit, so tief wie möglich, Ellbogen drücken die Knie auseinander.', '🧘'),
      m('Oberschenkel hinten im Sitzen', 40, 'Beine lang, mit geradem Rücken nach vorne lehnen.', '🙇'),
      m('Kind-Haltung', 45, 'Auf die Fersen setzen, Arme lang nach vorne, Stirn ablegen.', '🙏'),
    ],
  },
  {
    id: 'morgen', name: 'Morgens wach werden', for: 'any', text: 'Sanft durchbewegen. Etwa 5 Minuten.',
    moves: [
      m('Katze-Kuh', 40, 'Im Vierfüßlerstand abwechselnd Rücken rund machen und durchhängen lassen.', '🐈'),
      m('Weltbeste Dehnung', 40, 'Ausfallschritt, Hand innen neben den Fuß, anderen Arm zur Decke drehen.', '🌍', true),
      m('Hüftkreisen', 30, 'Im Stand große, langsame Kreise mit der Hüfte, Richtung wechseln.', '⭕'),
      m('Brustwirbel-Rotation', 30, 'Seitlich liegen, Knie angewinkelt, oberen Arm zur anderen Seite aufklappen.', '🔄', true),
      m('Schulterkreisen', 30, 'Große Kreise nach hinten, dann nach vorne.', '🙆'),
    ],
  },
  {
    id: 'ruecken', name: 'Rücken und Schreibtisch', for: 'any', text: 'Gegen langes Sitzen. Etwa 6 Minuten.',
    moves: [
      m('Katze-Kuh', 45, 'Im Vierfüßlerstand abwechselnd Rücken rund machen und durchhängen lassen.', '🐈'),
      m('Kind-Haltung seitlich', 40, 'In der Kind-Haltung beide Hände zu einer Seite wandern lassen.', '🙏', true),
      m('Brustwirbel-Rotation', 35, 'Seitlich liegen, oberen Arm zur anderen Seite aufklappen.', '🔄', true),
      m('Hüftbeuger im Ausfallschritt', 40, 'Hinteres Knie am Boden, Hüfte nach vorne schieben.', '🧎', true),
      m('Kobra', 30, 'Bauchlage, Hände unter den Schultern, Oberkörper sanft hochdrücken.', '🐍'),
    ],
  },
];

/** Passende Routine nach einem Training */
export function routineFor(type: string, pace: boolean, sets: boolean) {
  if (sets) return ROUTINES.find((r) => r.id === 'nach-kraft')!;
  if (pace) return ROUTINES.find((r) => r.id === 'nach-lauf')!;
  if (type === 'ride' || type === 'indoorRide') return ROUTINES.find((r) => r.id === 'nach-rad')!;
  return ROUTINES.find((r) => r.id === 'ruecken')!;
}

/** Ablauf mit Seitenwechsel als einzelne Schritte */
export function steps(r: Routine) {
  return r.moves.flatMap((mv) => (mv.sides ? [{ ...mv, side: 'links' }, { ...mv, side: 'rechts' }] : [{ ...mv, side: '' }]));
}
export const routineSecs = (r: Routine) => steps(r).reduce((s, x) => s + x.secs, 0);
