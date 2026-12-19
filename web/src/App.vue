<template>
  <RouterView v-slot="{ Component }">
    <Transition name="switch" type="transition" mode="out-in">
      <component :is="Component" />
    </Transition>
  </RouterView>
</template>

<style>
:root {
  --ink: #192449;
  --paper: #fff;
  --brand: #5650d9;
  --success: #2eb89c;
  --error: #bc395a;
  --tint: color-mix(in srgb, var(--brand) 11%, var(--paper));
}

body {
  margin: 0;
  font-family: "Helvetica Neue", Arial, "Hiragino Sans", Meiryo, sans-serif;
  color: var(--ink);
  background: var(--tint);
}

body::before {
  content: "";
  position: fixed;
  inset: 0;
  z-index: -1;
  background:
    radial-gradient(circle at 9% 9%, var(--paper) 1.6vmin, transparent calc(1.6vmin + 1px)),
    radial-gradient(circle at 90% 84%, var(--paper) 3vmin, transparent calc(3vmin + 1px)),
    radial-gradient(circle at 97% 16%, color-mix(in srgb, var(--success) 19%, var(--paper)) 21vmin, transparent calc(21vmin + 1px)),
    radial-gradient(circle at 4% 95%, color-mix(in srgb, var(--error) 17%, var(--paper)) 29vmin, transparent calc(29vmin + 1px));
}

#app {
  display: grid;
  place-items: center;
  min-height: 100svh;
}

main {
  width: min(640px, 92%);
  margin: 24px 0;
}

.top, .progress {
  display: flex;
  align-items: center;
}

.top {
  justify-content: space-between;
  margin: 0 4px 16px;
}

strong {
  font-size: 21px;
  font-weight: 900;
  letter-spacing: -.04em;
}

.progress {
  gap: 6px;
  font-size: 14px;
  font-weight: bold;
}

.progress span {
  margin-right: 6px;
}

.progress i {
  width: clamp(22px, 6vw, 36px);
  height: 6px;
  border-radius: 6px;
  background: rgb(from var(--brand) r g b / .17);
}

.progress i.reached {
  background: var(--brand);
}

section {
  text-align: center;
  padding: clamp(18px, 5vw, 40px);
  border-radius: clamp(24px, 6vw, 40px);
  background: var(--paper);
  box-shadow: 0 14px 50px rgb(from var(--ink) r g b / .06);
}

button {
  border: 0;
  border-radius: 16px;
  padding: .8em 1.6em;
  font: inherit;
  font-weight: bold;
  color: var(--ink);
  background: var(--tint);
  cursor: pointer;
  touch-action: manipulation;
}

button:disabled {
  cursor: default;
}

button:focus-visible {
  outline: 3px solid var(--brand);
  outline-offset: 4px;
}

[role="status"] {
  font-weight: bold;
  margin: 18px 0 0;
  font-size: 15px;
  line-height: 1.5;
}

.playing {
  padding-bottom: 16px;
}

.playing [role="status"] {
  min-height: 1.5em;
}

[role="status"]:has(+ button) {
  margin-bottom: 14px;
}

.right [role="status"] {
  color: var(--success);
}

.wrong [role="status"] {
  color: var(--error);
}

@media (prefers-reduced-motion: no-preference) {
  .switch-enter-active {
    transition: transform .5s cubic-bezier(.34, 1.56, .64, 1), opacity .25s ease-out;
  }

  .switch-leave-active {
    transition: transform .25s ease-in, opacity .25s ease-in;
  }

  .switch-enter-from {
    opacity: 0;
    transform: translateY(40px) scale(.92);
  }

  .switch-leave-to {
    opacity: 0;
    transform: translateY(-24px) scale(.96);
  }

  .card {
    transition: height .5s cubic-bezier(.34, 1.56, .64, 1);
  }

  .progress i {
    transition: background-color .4s ease-out;
  }

  section.wrong {
    animation: shake .32s ease-in-out;
  }

  .right [role="status"], .wrong [role="status"] {
    animation: feedback .3s ease-out;
  }
}

@keyframes shake {
  25% { transform: translateX(-3px); }
  55% { transform: translateX(2px); }
  80% { transform: translateX(-1px); }
}

@keyframes feedback {
  from { opacity: 0; transform: translateY(5px); }
}
</style>
