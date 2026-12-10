export const PIKACHU = 25;

export type KindId = "message" | "confirm" | "keyboard" | "pin" | "progress" | "starter" | "overlay" | "toast";

export interface DialogKind {
    id: KindId;
    label: string;
    artId: number;
    backOutcome: string;
    about: string;
    focusId: object;
}

export interface Result {
    title: string;
    outcome: string;
    detail: string;
    artId: number;
}

export const KINDS: DialogKind[] = [
    {
        id: "message",
        label: "Message",
        artId: PIKACHU,
        backOutcome: "You pressed Back.",
        about: "A native message dialog with a title, a paragraph and one OK button. Back closes it too.",
        focusId: {}
    },
    {
        id: "confirm",
        label: "Confirm",
        artId: PIKACHU,
        backOutcome: "You backed out. Pikachu stays on your team.",
        about: "Two buttons and a decision. The result tells a button press apart from Back.",
        focusId: {}
    },
    {
        id: "keyboard",
        label: "Keyboard",
        artId: PIKACHU,
        backOutcome: "You backed out. No nickname saved.",
        about: "A native keyboard dialog. What you typed is read back when you press Save.",
        focusId: {}
    },
    {
        id: "pin",
        label: "PIN pad",
        artId: 0,
        backOutcome: "You backed out. The door stays locked.",
        about: "A four-digit PIN pad. 1234 opens the door; anything else shows Wrong PIN and lets you try again.",
        focusId: {}
    },
    {
        id: "progress",
        label: "Progress",
        artId: 0,
        backOutcome: "You backed out while the requests were still running.",
        about: "A progress dialog that stays up while 10 Pokémon load in parallel, then closes itself.",
        focusId: {}
    },
    {
        id: "starter",
        label: "Choose your starter",
        artId: 0,
        backOutcome: "You backed out. No starter chosen.",
        about: "A dialog composed from parts: a title, three action cards in an item group, a side card with artwork, and two buttons.",
        focusId: {}
    },
    {
        id: "overlay",
        label: "Custom overlay",
        artId: 113,
        backOutcome: "You pressed Back. The overlay closed and the key went no further.",
        about: "Not a native dialog: a scrim, a rounded panel and two buttons drawn by the screen. It holds focus until you choose or press Back.",
        focusId: {}
    },
    {
        id: "toast",
        label: "Toast",
        artId: PIKACHU,
        backOutcome: "",
        about: "A short message drawn by the host scene, not by this screen. There is nothing to dismiss.",
        focusId: {}
    }
];

export const STARTERS = [
    { id: 1, name: "Bulbasaur", type: "Grass" },
    { id: 4, name: "Charmander", type: "Fire" },
    { id: 7, name: "Squirtle", type: "Water" }
];

export const INITIAL_RESULT: Result = {
    title: "Nothing yet",
    outcome: "Open a dialog on the left. What you choose, and how long the dialog stayed open, shows up here.",
    detail: "",
    artId: 0
};
