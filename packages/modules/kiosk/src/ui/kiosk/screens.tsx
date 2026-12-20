type ScreenProps = {
  machineId: string;
};

/** The identifier chip every enrolment/disabled screen shows. */
function MachineId({ machineId }: ScreenProps) {
  return (
    <code className="bg-background rounded-xl px-6 py-4 font-mono text-3xl tracking-widest md:text-6xl">
      {machineId}
    </code>
  );
}

/**
 * Shown while Chronos does not know this box. Keeps the heartbeat polling, so
 * enrolling it in Iris reaches the box without a restart.
 */
export function EnrolmentScreen({ machineId }: ScreenProps) {
  return (
    <div className="bg-muted flex h-screen w-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-3xl font-bold">
        Ez a kijelző még nincs regisztrálva
      </h1>
      <p className="max-w-xl text-lg">
        Vedd fel a Filc admin felületén, a Kijelzők oldalon, az alábbi
        gépazonosítóval.
      </p>
      <MachineId machineId={machineId} />
      <p className="text-muted-foreground text-sm">
        A kijelző félpercenként újrapróbálja.
      </p>
    </div>
  );
}

type DisabledScreenProps = ScreenProps & {
  kioskName: string;
};

/** Shown while the box is enrolled but switched off in Iris. */
export function DisabledScreen({ kioskName, machineId }: DisabledScreenProps) {
  return (
    <div className="bg-muted flex h-screen w-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-3xl font-bold">Ez a kijelző le van tiltva</h1>
      <p className="max-w-xl text-lg">{kioskName}</p>
      <MachineId machineId={machineId} />
      <p className="text-muted-foreground text-sm">
        Engedélyezd az Iris admin felületén, és a kijelző magától elindul.
      </p>
    </div>
  );
}

type ModuleDisabledScreenProps = ScreenProps & {
  moduleId: string;
};

/** Shown when the kiosk or its enrolled kind's module is switched off. */
export function ModuleDisabledScreen({
  machineId,
  moduleId,
}: ModuleDisabledScreenProps) {
  return (
    <div className="bg-muted flex h-screen w-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-3xl font-bold">Ez a kijelző funkció le van tiltva</h1>
      <p className="max-w-xl text-lg">
        A(z){' '}
        <code className="bg-background rounded px-2 py-1 font-mono">
          {moduleId}
        </code>{' '}
        modul le van tiltva.
      </p>
      <MachineId machineId={machineId} />
      <p className="text-muted-foreground text-sm">
        Engedélyezd az Iris admin felületén, és a kijelző magától újraindul.
      </p>
    </div>
  );
}

/** Shown when the heartbeat cannot reach Chronos at all. */
export function UnavailableScreen({ machineId }: ScreenProps) {
  return (
    <div className="bg-muted flex h-screen w-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-3xl font-bold">
        Ez a kijelző jelenleg nem érhető el
      </h1>
      <p className="max-w-xl text-lg">A kioszk szerver nem válaszol.</p>
      <MachineId machineId={machineId} />
      <p className="text-muted-foreground text-sm">
        A kijelző félpercenként újrapróbálja.
      </p>
    </div>
  );
}

/** Reached when the URL carries no machine id at all — a hand-typed URL, never
 *  a box. */
export function MissingMachineId() {
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-bold">Hiányzó gépazonosító</h1>
      <p className="max-w-xl">
        A kijelzőt a <code>?machine=&lt;gépazonosító&gt;</code> paraméterrel
        kell megnyitni.
      </p>
    </div>
  );
}
