export const THEME_KEY = "theme";

/** Runs in <head> before paint: applies a saved light choice. Dark needs no attribute. */
export const THEME_SCRIPT = `try{if(window.localStorage.getItem("${THEME_KEY}")==="light")document.documentElement.dataset.theme="light"}catch(e){}`;
