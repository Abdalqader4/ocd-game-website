(() => {
  "use strict";
  const one = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const create = (tag, text = "") => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const config = window.gameSite || {};
  const clean = value => typeof value === "string" ? value.trim() : "";
  function approvedURL(value) {
    const raw = clean(value);
    if (!/^https:\/\/[^/]/i.test(raw) || /[\s\\]/.test(raw)) return "";
    try {
      const url = new URL(raw);
      const parts = url.hostname.split(".");
      if (parts.length < 2 || parts.some(label => !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i.test(label))) return "";
      return !url.username && !url.password && !/^\d+$/.test(parts.at(-1)) ? url.href : "";
    } catch { return ""; }
  }
  function setupProject() {
    const url = approvedURL(config.gameURL);
    const links = all("[data-launch]");
    const embed = approvedURL(config.embedURL);
    if (url && config.verified === true) {
      for (const link of links) link.href = url;
      one("#direct").href = url;
      const canEmbed = /^https:\/\/itch\.io\/embed-upload\/\d+(\?|$)/.test(embed);
      const direct = /^https?:$/.test(location.protocol) && typeof DecompressionStream === "function"
          && config.buildPath === "game/v192/";
      if (direct || canEmbed) {
        const target = direct ? new URL(config.buildPath, location.href).href : embed;
        if (direct) for (const link of links) link.href = target;
        setupPlayer(links, target, direct);
      }
    } else {
      for (const link of links) {
        link.href = "#characters";
        link.textContent = "عاين الشخصيات";
      }
    }
    const team = config.team || {};
    const section = one("#team");
    const add = text => {
      if (text) { section.append(create("p", text)); section.hidden = false; }
    };
    add(clean(team.university));
    if (clean(team.supervisor)) add("بإشراف " + clean(team.supervisor));
    for (const member of Array.isArray(team.members) ? team.members : []) {
      if (!clean(member?.name)) continue;
      add(clean(member.name));
      insertMedia(member.photo, section.lastElementChild, "");
    }
  }
  function setupPlayer(links, embed, direct) {
    const player = one("#player");
    if (!player.showModal) return;
    const mount = one("#mount");
    mount.classList.toggle("self-hosted", direct);
    const wait = one("#waiting");
    const note = one("#player-note");
    const expand = one("#expand");
    const defaultNote = note.textContent;
    let opener, timer, expandedHere = false;

    function setExpanded(value) {
      player.classList.toggle("expanded", value);
      expand.textContent = value ? "تصغير الشاشة" : document.fullscreenEnabled ? "ملء الشاشة" : "تكبير اللعبة";
      expand.setAttribute("aria-pressed", String(value));
    }
    expand.hidden = false;
    document.addEventListener("fullscreenchange", () => {
      if (document.fullscreenElement || !expandedHere) return;
      expandedHere = false;
      setExpanded(false);
    });
    expand.onclick = async () => {
      if (player.classList.contains("expanded")) {
        setExpanded(false);
        if (expandedHere && document.fullscreenElement) await document.exitFullscreen().catch(() => {});
        return;
      }
      // Fit the available window even when the browser declines native fullscreen.
      setExpanded(true);
      if (!document.fullscreenEnabled || document.fullscreenElement) return;
      try {
        await document.documentElement.requestFullscreen();
        expandedHere = true;
        if (!player.open) await document.exitFullscreen();
      } catch {
        expandedHere = false;
      }
    };

    function start() {
      if (player.open) return;
      note.textContent = defaultNote;
      wait.hidden = false;
      setExpanded(false);
      player.showModal();
      document.documentElement.classList.add("playing");
      const frame = create("iframe");
      frame.title = "أبطال ضد الوسواس — النسخة التجريبية";
      frame.allow = "autoplay; fullscreen; gamepad";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      // The exported page displays Godot's own progress as soon as the shell loads.
      frame.addEventListener("load", () => {
        if (!frame.isConnected) return;
        clearTimeout(timer);
        wait.hidden = true;
      }, {once:true});
      timer = setTimeout(() => {
        wait.hidden = true;
        note.textContent = "استغرق التحميل وقتًا طويلًا. يمكنك الانتظار أو فتح اللعبة على منصّتها.";
      }, 30000);
      frame.src = embed;
      mount.replaceChildren(frame);
    }

    function stop() {
      if (!player.open) return;
      clearTimeout(timer);
      mount.replaceChildren();
      if (expandedHere && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      player.close();
      document.documentElement.classList.remove("playing");
      opener?.focus({preventScroll:true});
    }
    function leave() {
      stop();
      if (history.state?.playing) history.back();
    }
    for (const link of links) {
      link.setAttribute("aria-haspopup", "dialog");
      link.onclick = event => {
        event.preventDefault();
        if (player.open) return;
        opener = link;
        history.pushState({playing:true}, "", "#demo");
        start();
      };
    }
    window.addEventListener("message", event => {
      if (!direct || !player.open || event.origin !== location.origin ||
          event.source !== mount.querySelector("iframe")?.contentWindow) return;
      if (event.data === "ocd-load-error") {
        wait.hidden = true;
        note.textContent = "تعذّر تحميل اللعبة. يمكنك تجربة النسخة الاحتياطية.";
        setExpanded(false);
        one("#direct").focus();
      } else if (event.data === "ocd-game-ready") note.textContent = defaultNote;
    });
    one("#leave").onclick = leave;
    player.addEventListener("cancel", event => {
      event.preventDefault();
      leave();
    });
    window.addEventListener("popstate", () => {
      if (history.state?.playing && location.hash === "#demo") start();
      else stop();
    });
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", () => {
      if (history.state?.playing && location.hash === "#demo") start();
    });
  }

  function insertMedia(path, container, alt) {
    if (!/^(art|assets)\/[a-z0-9_-]+\.(webp|png|jpe?g)$/i.test(path || "")) return;
    const img = new Image();
    img.alt = alt;
    img.onload = () => {
      if (container.tagName === "FIGURE") container.replaceChildren(img);
      else container.prepend(img);
    };
    img.src = path;
  }

  function gameImages() {
    for (const game of all("#games li")) {
      const shot = config.screenshots?.[game.id];
      if (clean(shot?.alt)) insertMedia(shot.src, one("figure", game), shot.alt);
    }
  }

  function openTarget() {
    if (location.hash === "#privacy") {
      one("#privacy").open = true;
      one("#privacy").scrollIntoView({block:"start"});
    }
  }
  window.addEventListener("hashchange",openTarget);
  for (const link of all('a[href="#privacy"]')) link.addEventListener("click", () => {
    one("#privacy").open = true;
    if (location.hash === link.hash) openTarget();
  });

  function studio() {
    const people = ["arab_boy","african_girl","east_asian_boy","arab_girl","african_boy","east_asian_girl"];
    const outfits = ["default","explorer","sport","stars"];
    const foes = ["monster","checking","cleanliness","ordering","repetition","symmetry"];
    const numbers = ["١","٢","٣","٤","٥","٦"];
    let hero = 0, suit = 1, foe = 0;
    const stage = one(".portraits");
    function group(label,items,action,images) {
      const box = create("fieldset");
      box.append(create("legend",label));
      items.forEach((title,index)=>{
        const button = create("button",images ? "" : title);
        if(images){
          const img = new Image();
          img.loading="lazy";
          img.alt="";
          img.src="art/"+images[index]+".webp";
          button.setAttribute("aria-label",title);
          button.append(img);
        }
        button.onclick = ()=>{action(index);update()};
        box.append(button);
      });
      one("#choices").append(box);
      return box;
    }
    const clothes = ["العادي","المغامر","الرياضي","النجوم"];
    const heroes=group("اختر بطلك",numbers.map(n=>"الشخصية "+n),i=>hero=i,people.map(p=>p+"_default"));
    const wardrobe=group("الزيّ",clothes,i=>suit=i);
    const monsters=group("اختر الوحش",numbers.map(n=>"الوحش "+n),i=>foe=i,foes);
    function update() {
      wardrobe.hidden = people[hero].endsWith("girl");
      const selected = wardrobe.hidden ? 0 : suit;
      for(const [group,i] of [[heroes,hero],[wardrobe,selected],[monsters,foe]]) {
        all("button",group).forEach((b,n)=>b.setAttribute("aria-pressed",String(i===n)));
      }
      const character=one("#heroImage"), monster=one("#foeImage");
      character.src = "art/"+(hero===0 && selected===1 ? "boy" : people[hero]+"_"+outfits[selected])+".webp";
      monster.src = "art/"+foes[foe]+".webp";
      character.alt = "الشخصية "+numbers[hero]+" بالزيّ "+clothes[selected];
      monster.alt = "الوحش الورقي "+numbers[foe];
      one("#current").textContent = "الشخصية "+numbers[hero]+" من ٦";
    }
    function step(by) { hero=(hero+by+people.length)%people.length; update(); }
    one("#next").onclick=()=>step(1);
    one("#previous").onclick=()=>step(-1);
    stage.addEventListener("keydown",event=>{
      if(!["ArrowLeft","ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      step(event.key==="ArrowLeft"?1:-1);
    });
    let finger;
    stage.onpointerdown=e=>{
      if(!e.isPrimary || e.button!==0) {finger=null;return}
      finger=e;
      stage.setPointerCapture(e.pointerId);
    };
    stage.onpointercancel=()=>finger=null;
    stage.onpointerup=e=>{
      if(!finger || e.pointerId!==finger.pointerId)return;
      const x=e.clientX-finger.clientX,y=e.clientY-finger.clientY;
      finger=null;
      if(Math.abs(x)>36 && Math.abs(x)>Math.abs(y)*1.3)step(Math.sign(x));
    };
    update();
    one(".switcher").hidden=false;
    one("#choices").hidden=false;
  }

  setupProject();

  gameImages();
  studio();
  openTarget();
})();
