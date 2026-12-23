/* AixoHR brand motion, dependency-free. See README.md for integration. */
if (!customElements.get('aixo-motion')) customElements.define('aixo-motion',class extends HTMLElement {
 constructor(){
 super()
 this.attachShadow({mode:'open'}).innerHTML=`
<style>
:host{display:inline-block;width:var(--aixo-width,150px);vertical-align:middle;color:inherit;line-height:0;overflow:hidden;transition:width .22s ease}
:host([hidden]){display:none}
svg{width:var(--aixo-width,150px);overflow:visible}
:host([mode=side][collapsed]){width:calc(var(--aixo-width,150px)*.22)}
.name{transition:opacity .12s ease .09s,clip-path .21s ease;clip-path:inset(-10% -5% -10% -5%)}
:host([mode=side][collapsed]) .name{transition-delay:0s;clip-path:inset(-10% 100% -10% -5%);opacity:0}
:host([mode=intro]){width:min(72vw,336px);overflow:visible}
:host([mode=intro]) svg{width:100%}
:host([mode=intro]) .mark{animation:slide 1.05s cubic-bezier(.65,0,.18,1) both}
:host([mode=intro]) .name{animation:reveal .49s .55s cubic-bezier(.2,.8,.25,1) both}
:host([mode=intro]) .ink{animation:draw .51s ease-out both;stroke-dasharray:1}
:host([mode=intro]) .cross{animation-delay:.24s}
.track{display:none}
:host([mode=intro]) .track{display:block;margin:10% auto 0;height:3px;width:58%;overflow:hidden;background:color-mix(in srgb,currentColor 9%,transparent);border-radius:3px;animation:appear .2s .94s both}
.track:after{content:"";display:block;width:55%;height:100%;background:linear-gradient(90deg,#c50077,#ff5125,#ffbf00);border-radius:inherit;animation:sweep 1.18s .9s infinite ease-in-out both}
:host([mode=busy]){width:var(--aixo-size,36px)}
:host([mode=busy]) .name{display:none}
:host([mode=busy]) svg{width:calc(var(--aixo-size,36px)*4.54545)}
:host([mode=busy]) .ink{stroke-dasharray:1;animation:loop 1.45s ease-in-out infinite}
:host([mode=busy]) .cross{animation-delay:.17s}
@keyframes draw{from{stroke-dashoffset:1.02}to{stroke-dashoffset:0}}
@keyframes slide{0%,42%{transform:translateX(56px)}to{transform:none}}
@keyframes reveal{from{opacity:0;clip-path:inset(-10% 100% -10% -5%);transform:translateX(-9px)}to{opacity:1;transform:none}}
@keyframes sweep{from{transform:translateX(-110%)}to{transform:translateX(195%)}}
@keyframes appear{from{opacity:0}to{opacity:1}}
@keyframes loop{0%{stroke-dashoffset:1.03;opacity:.2}45%,72%{stroke-dashoffset:0;opacity:1}100%{stroke-dashoffset:-1.03;opacity:.2}}
@media(prefers-reduced-motion:reduce){*,.track:after,:host{animation:none!important;transition:none!important}.track{visibility:hidden}}
</style>
<svg viewBox="0 0 146 34" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<defs>
<linearGradient id="warm" gradientUnits="userSpaceOnUse" x1="3" y1="21" x2="30" y2="12"><stop stop-color="#c70078"/><stop offset=".5" stop-color="#fa4b22"/><stop offset="1" stop-color="#ffbf00"/></linearGradient>
</defs>
<g class="mark" stroke="url(#warm)" stroke-width="5.8">
<path class="ink" pathLength="1" d="M4 28.5L16 5.5L28.5 28.5"/>
<path class="ink cross" pathLength="1" d="M8 21Q14 24 19 23" stroke-width="5"/>
</g>
<g class="name" stroke="currentColor" stroke-width="4.9">
<ellipse cx="48" cy="20" rx="8.1" ry="7.1"/><path d="M56 13V27M64 13V27M72 13L84 27M84 13L72 27"/>
<circle cx="64" cy="6" r="2.7" stroke="none" fill="currentColor"/>
<ellipse cx="98" cy="20" rx="8" ry="7.1"/>
<path d="M113 6V27M113 19C113 11 126 10 126 19V27M134 13V27M134 20Q134 13 143 13"/>
</g></svg><div class="track"></div>`
 }
 connectedCallback(){
 if(!this.hasAttribute('role'))this.setAttribute('role',this.getAttribute('mode')==='side'?'img':'status')
 if(!this.hasAttribute('aria-label'))this.setAttribute('aria-label',this.getAttribute('mode')==='side'?'AixoHR':'Loading AixoHR')
 }
})
