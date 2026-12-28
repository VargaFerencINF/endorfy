// Látszik-e az ablak. A tálcára zárt Electron-ablakban a document.hidden hamis marad, ezért a főprogram szól.
export const seen = { hidden: false };
export const unseen = () => document.hidden || seen.hidden;
