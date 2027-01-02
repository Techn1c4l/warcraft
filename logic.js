// -----------------------------------------------------------------------------
// 1. Runtime state and shared game helpers
// -----------------------------------------------------------------------------

const maxHPModifier = 5.0;

const version = "1.0.0";
const $ = id => document.getElementById(id);
const U = {};
const order = ["horde", "alliance"];
let openingPass = false;
let turn = 0;
let currentTeam = "horde";
let phaseRemaining = 0;  
let round = 1;
let score = { horde: 0, alliance: 0 };
let selected = "";
let activationLocked = false;
let activationPrepared = false;
let activatedThisRound = { horde: [], alliance: [] };
let mode = "";
let pending = null;
let diceRollState = null;
let openingRollState = null;
let firstTeam = "horde";
let turnMode = "alternating";
let hpModifier = 1.0;
let matchStarted = true;
let logs = [];
let over = false;
const soundQueue = [];
let soundPlaying = false;
let currentSound = null;
const audioCache = new Map();
let adviceDismissedUnit = "";
let adviceDismissedText = "";
let adviceFadeTimer = null;
let lockedOrder = { horde: null, alliance: null };

function whenAnimationsDone(callback) {
  const animations = document.getAnimations();
  if (animations.length === 0) {
    callback();
    return;
  }
  Promise.all(animations.map(a => a.finished.catch(() => {}))).then(callback);
}

function isAnyDialogOpen() {
  return $("diceDialog").classList.contains("open")
    || $("openingDiceDialog").classList.contains("open")
    || $("logDialog").classList.contains("open")
    || $("modal").style.display === "flex";
}

// Teams alternate activations. Each team chooses one unit that has not acted this round.
const team = () => currentTeam;

// Units that can be activated this round: alive, or dead-but-respawnable.
function activatableUnits(teamId) {
  return roster(teamId).filter(unit => unit && (alive(unit) || canRespawn(unit)));
}

// How many activations a whole-team-like phase grants this team.
// Alternating mode is always 1.
function phaseSize(teamId) {
  if (!isWholeTeamLike()) return 1;
  return activatableUnits(teamId).length;
}

// True when every activatable unit of every team has activated this round.
function roundComplete() {
  return order.every(teamId =>
    activatableUnits(teamId).every(unit => activatedThisRound[teamId].includes(unit.id))
  );
}

// Start a team's phase. Sets currentTeam and the remaining activation count.
function beginTeamPhase(teamId) {
  currentTeam = teamId;
  phaseRemaining = phaseSize(teamId);
}

function isWholeTeamLike() {
  return turnMode === "wholeTeam" || turnMode === "elimination";
}

function isDualAbilityMode() {
  return turnMode === "wholeTeam" || turnMode === "elimination";
}

function isEliminationMode() {
  return turnMode === "elimination";
}

function canRespawn(unit) {
  if (!unit) return false;
  if (!isEliminationMode()) return true;
  return false;
}

function clampHpModifier(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1.0;
  return Math.max(1.0, Math.min(maxHPModifier, Math.round(n * 10) / 10));
}

function applyHpModifier(value) {
  hpModifier = clampHpModifier(value);
  const input = $("hpModifier");
  if (input) input.value = hpModifier.toFixed(1);
}

function abilityScaleFactor() {
  return 1 + (hpModifier - 1) * 0.5;
}

// Scale an ability amount by the HP modifier.
//   amount     — the base value to scale (from definition.amount / amounts[i])
//   definition — optional; reads a per-ability scale if present (default 0.5 pace)
function scaledAmount(amount, definition) {
  const base = typeof amount === 'number' ? amount : 0;
  const scale = definition && typeof definition.scale === 'number' ? definition.scale : 1.5;
  const factor = Math.pow(scale, hpModifier - 1);
  return Math.ceil(base * factor);
}

function scaledAmounts(definition, field = 'amounts') {
  const arr = definition && Array.isArray(definition[field]) ? definition[field] : [];
  const factor = 1 + (hpModifier - 1) * 0.5;
  return arr.map(n => Math.ceil((typeof n === 'number' ? n : 0) * factor));
}

const enemy = teamId => teamId === "horde" ? "alliance" : "horde";
const roster = teamId => GAME_DATA.teams[teamId].units.map(definition => U[definition.id]);
const availableUnits = teamId => {
  const notYet = unit => !activatedThisRound[teamId].includes(unit.id);
  const selectable = unit => alive(unit) || canRespawn(unit);

  if (!isWholeTeamLike() && lockedOrder[teamId]) {
    return lockedOrder[teamId]
      .map(id => U[id])
      .filter(unit => unit && notYet(unit) && selectable(unit));
  }

  return roster(teamId).filter(notYet).filter(selectable);
};
const active = () => {
  const chosen = U[selected];
  if (chosen && chosen.team === team()) return chosen;
  return availableUnits(team())[0] || null;
};
const alive = unit => !!unit && unit.hp > 0;
const isAdviceOn = () => $("adviceToggle") ? $("adviceToggle").checked : false;
const isSoundOn = () => $("soundToggle") ? $("soundToggle").checked : false;

function resolveAttackTarget(target) {
  const action = {
    type: 'harmful',
    target: target,
    redirected: false,
    cancelled: false
  };
  dispatchEffects(target, 'beforeAttackTarget', action);
  return action.target || target;
}

const roll = () => 1 + Math.floor(Math.random() * 6);
const path = (folder, file) => `icons/${folder}/${file}`;

// -----------------------------------------------------------------------------
// Local save system
// The game is saved automatically in this browser. Saves are versioned so a
// future code update can reject an incompatible snapshot without breaking play.
// -----------------------------------------------------------------------------

const SAVE_KEY = "warcraft2SkirmishSave";
const SAVE_VERSION = 4;

// Only mutable gameplay fields are persisted. Names, icons, ability definitions,
// team membership, and max HP always come from the current GAME_DATA definitions.
const SAVED_UNIT_FIELDS = [
  'hp', 'usedA', 'usedB', 'usedOff', 'usedDef', '_dead'
];

function initializeUnits() {
  for (const teamId of order) {
    for (const definition of GAME_DATA.teams[teamId].units) {
      const maxHp = Math.round(definition.hp * hpModifier);
      U[definition.id] = {
        ...definition,
        team: teamId,
        effects: [],
        maxHp,
        hp: maxHp,
        medals: { kills: 0, help: 0 },
        usedA: false,
        usedB: false,
        usedOff: false,
        usedDef: false,
        _dead: false
      };
    }
  }
}

function createSaveSnapshot() {
  const savedUnits = {};

  for (const [id, unit] of Object.entries(U)) {
    savedUnits[id] = {};
    for (const field of SAVED_UNIT_FIELDS) {
      savedUnits[id][field] = unit[field];
    }
    savedUnits[id].effects = serializeEffects(unit);
  }

  // Pending target callbacks are functions and cannot be serialized. Do not
  // overwrite the last stable save while a target is being chosen; reloading
  // then safely returns to the state immediately before that selection began.
  const savedDiceState = diceRollState
    ? {
        ...diceRollState,
        // A refresh during the visual animation should simply allow that player
        // to roll again. Completed rolls and their results are retained.
        attackAnimating: false,
        defenseAnimating: false
      }
    : null;

  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    turn,
    currentTeam,
    phaseRemaining,
    round,
    score: { horde: score.horde, alliance: score.alliance },
    selected,
    activationLocked,
    activatedThisRound: {
      horde: [...activatedThisRound.horde],
      alliance: [...activatedThisRound.alliance]
    },
    lockedOrder: {
      horde: lockedOrder.horde ? [...lockedOrder.horde] : null,
      alliance: lockedOrder.alliance ? [...lockedOrder.alliance] : null
    },
    over,
    firstTeam,
    turnMode,
    hpModifier,
    matchStarted,
    openingRollState: openingRollState
      ? {
          ...openingRollState,
          hordeAnimating: false,
          allianceAnimating: false
        }
      : null,
    units: savedUnits,
    logs: logs.slice(0, 100),
    diceRollState: savedDiceState,
    tableMode: $("tableMode") ? $("tableMode").checked : false,
    advice: $("adviceToggle") ? $("adviceToggle").checked : true,
    sound: $("soundToggle") ? $("soundToggle").checked : true,
  };
}

function saveGame() {
  // Avoid persisting partial multi-target effects while a follow-up target is
  // still being selected. The previous stable snapshot remains recoverable.
  if (mode === "target") return;

  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(createSaveSnapshot()));
  } catch (error) {
    // Storage can be disabled or full (for example, in private browsing modes).
    console.warn(L.errors.save, error);
  }
}

function isValidDiceSave(saved) {
  if (!saved || typeof saved !== "object") return false;
  if (!U[saved.attackerId] || !U[saved.targetId]) return false;
  if (typeof saved.skipDefense !== "boolean") return false;
  if (!Number.isInteger(saved.attackBonus)) return false;
  if (!Number.isInteger(saved.defenseBonus)) return false;

  const validRoll = value => value === null || (Number.isInteger(value) && value >= 1 && value <= 6);
  if (!validRoll(saved.attackRoll) || !validRoll(saved.defenseRoll)) return false;

  if (saved.attackRolled && !Number.isInteger(saved.attackRoll)) return false;
  if (!saved.skipDefense && saved.defenseRolled && !Number.isInteger(saved.defenseRoll)) return false;

  return true;
}

function isValidOpeningRollSave(saved) {
  if (!saved || typeof saved !== "object") return false;
  const validRoll = value => value === null || (Number.isInteger(value) && value >= 1 && value <= 6);
  return validRoll(saved.hordeRoll) && validRoll(saved.allianceRoll);
}

function restoreGame() {
  let saved;

  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;

    saved = JSON.parse(raw);
    if (!saved || ![1, 2, 3, SAVE_VERSION].includes(saved.version) || !saved.units) return false;

    hpModifier = clampHpModifier(saved.hpModifier !== undefined ? saved.hpModifier : 1.0);

    initializeUnits();

    for (const [id, unit] of Object.entries(U)) {
      const stored = saved.units[id];
      if (!stored || typeof stored !== "object") continue;

      for (const field of SAVED_UNIT_FIELDS) {
        const value = stored[field];

        if (typeof unit[field] === "boolean") {
          if (typeof value === "boolean") unit[field] = value;
        } else if (typeof unit[field] === "number") {
          if (Number.isFinite(value)) {
            const limits = {
              hp: [0, unit.maxHp]
            };
            const [min, max] = limits[field] || [-1000000, 1000000];
            unit[field] = Math.max(min, Math.min(max, Math.trunc(value)));
          }
        }
      }

      if (stored.medals && typeof stored.medals === "object") {
        unit.medals = {
          kills: Number.isSafeInteger(stored.medals.kills) && stored.medals.kills >= 0 ? stored.medals.kills : 0,
          help: Number.isSafeInteger(stored.medals.help) && stored.medals.help >= 0 ? stored.medals.help : 0
        };
      }

      // Keep the defeated flag consistent with HP even if an old/corrupt save
      // contains contradictory values.
      if (unit.hp <= 0) unit._dead = true;

      if (Array.isArray(stored.effects)) {
        restoreEffects(unit, stored.effects);
      }
    }

    turn = Number.isSafeInteger(saved.turn) && saved.turn >= 0 ? saved.turn : 0;
    round = Number.isSafeInteger(saved.round) && saved.round >= 1 ? saved.round : 1;
    score = {
      horde: Number.isSafeInteger(saved.score?.horde) && saved.score.horde >= 0 ? saved.score.horde : 0,
      alliance: Number.isSafeInteger(saved.score?.alliance) && saved.score.alliance >= 0 ? saved.score.alliance : 0
    };
    over = saved.over === true;
    firstTeam = saved.firstTeam === "alliance" ? "alliance" : "horde";
    turnMode = saved.turnMode === "wholeTeam" ? "wholeTeam" : saved.turnMode === "elimination" ? "elimination" : "alternating";
    const savedTeam = (typeof saved.selected === "string" && U[saved.selected])
        ? U[saved.selected].team
        : "horde";
      currentTeam = saved.currentTeam === "alliance" ? "alliance"
        : saved.currentTeam === "horde" ? "horde"
        : savedTeam;
      phaseRemaining = Number.isInteger(saved.phaseRemaining) && saved.phaseRemaining >= 0
        ? saved.phaseRemaining
        : phaseSize(currentTeam);

    if (saved.version >= 3 && saved.activatedThisRound) {
      activatedThisRound = {
        horde: Array.isArray(saved.activatedThisRound.horde)
          ? saved.activatedThisRound.horde.filter(id => roster("horde").some(unit => unit.id === id))
          : [],
        alliance: Array.isArray(saved.activatedThisRound.alliance)
          ? saved.activatedThisRound.alliance.filter(id => roster("alliance").some(unit => unit.id === id))
          : []
      };
      activationLocked = saved.activationLocked === true;
    } else {
      // Migrate old fixed-roster rotation saves into the new round-usage lists.
      const turnInRound = turn % 8;
      const firstCount = Math.floor((turnInRound + 1) / 2);
      const otherCount = Math.floor(turnInRound / 2);
      const otherTeam = enemy(firstTeam);
      activatedThisRound = {
        [firstTeam]: roster(firstTeam).slice(0, firstCount).map(unit => unit.id),
        [otherTeam]: roster(otherTeam).slice(0, otherCount).map(unit => unit.id)
      };
      const legacyCurrent = GAME_DATA.teams[team()].units[
        Math.floor(turnInRound / 2) % GAME_DATA.teams[team()].units.length
      ];
      selected = legacyCurrent ? legacyCurrent.id : "";
      activationLocked = !!(selected && (U[selected].usedA || U[selected].usedB));
    }

    if (saved.lockedOrder && typeof saved.lockedOrder === "object") {
      const validOrder = arr =>
        Array.isArray(arr)
          ? arr.filter(id => typeof id === "string" && U[id])
          : null;
      lockedOrder = {
        horde: validOrder(saved.lockedOrder.horde),
        alliance: validOrder(saved.lockedOrder.alliance)
      };
    } else {
      lockedOrder = { horde: null, alliance: null };
    }

    if (turnMode === "wholeTeam")
    {
      lockedOrder = { horde: null, alliance: null };
    }

    // v1 saves predate the opening roll and are treated as already-started matches.
    matchStarted = saved.version === 1 ? true : saved.matchStarted !== false;
    openingRollState = !matchStarted && isValidOpeningRollSave(saved.openingRollState)
      ? {
          ...saved.openingRollState,
          hordeAnimating: false,
          allianceAnimating: false
        }
      : null;
    logs = Array.isArray(saved.logs)
      ? saved.logs.filter(entry => typeof entry === "string").slice(0, 100)
      : [];

    if (saved.version >= 3) {
      const candidate = typeof saved.selected === "string" ? U[saved.selected] : null;
      selected = candidate
        && candidate.team === team()
        && !activatedThisRound[candidate.team].includes(candidate.id)
        ? candidate.id
        : (matchStarted ? availableUnits(team())[0]?.id || "" : "");
    } else if (matchStarted && !selected) {
      selected = availableUnits(team())[0]?.id || "";
    }

    // Target selection is intentionally not restored because its continuation
    // is a JavaScript callback. A pending dice dialog, however, is serializable.
    mode = "";
    pending = null;

    diceRollState = isValidDiceSave(saved.diceRollState)
      ? {
          ...saved.diceRollState,
          attackAnimating: false,
          defenseAnimating: false
        }
      : null;

    if (saved.version < 3 && diceRollState) activationLocked = true;

    if ($("tableMode")) {
      $("tableMode").checked = saved.tableMode === true;
      document.body.classList.toggle("table-mode", $("tableMode").checked);
    }

    if ($("adviceToggle")) {
      $("adviceToggle").checked = saved.advice !== false;   // default true
    }

    if ($("soundToggle")) {
      $("soundToggle").checked = saved.sound !== false;   // default true
    }

    addLog(L.logs.restored);

    if (matchStarted) {
      render();
      if (diceRollState) restoreDiceDialog();
      // Track the layout for a moment — the saved tablet mode may trigger a
      // transition, and the advice bubble needs to follow the cards.
      trackAdviceUntilStable();
    } else {
      openOpeningDiceDialog();
    }

    return true;
  } catch (error) {
    console.warn(L.errors.restore, error);
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (storageError) {
      console.warn(L.errors.removeSave, storageError);
    }
    return false;
  }
}

// The battle log is newest-first and intentionally capped to avoid unbounded growth.
function addLog(message) {
  logs.unshift(message);
  logs = logs.slice(0, 100);
  $("log").innerHTML = logs.map(entry => `<p>${entry}</p>`).join("");
}

// Remove every temporary status. Used when a defeated unit respawns.
function clearAllStatuses(unit) {
  clearEffects(unit);
}

function getAudio(name)
{
  let audio = audioCache.get(name);
  if (!audio)
  {
    audio = new Audio('sounds/' + name);
    audio.preload = 'auto';
    audioCache.set(name, audio);
  }
  return audio;
}

function playSound(name)
{
  if(!isSoundOn())
  {
    return;
  }

  soundQueue.push(name);

  if (!soundPlaying)
  {
    playNextSound();
  }
}

function playNextSound()
{
  if (soundQueue.length === 0)
  {
    soundPlaying = false;
    return;
  }

  soundPlaying = true;
  const name = soundQueue.shift();
  const sound = getAudio(name);
  sound.volume = GAME_DATA.settings.soundVolume;
  sound.currentTime = 0;

  let advanced = false;
  const advance = (reason) => {
    if (advanced) return;
    advanced = true;
    clearTimeout(safetyTimer);
    playNextSound();
  };

  sound.addEventListener('ended', () => advance('ended'), { once: true });
  sound.addEventListener('error', () => advance('error'), { once: true });

  const safetyTimer = setTimeout(() => advance('timeout'), 3500);

  const p = sound.play();
  if (p && typeof p.catch === 'function')
  {
    p.catch(() => advance('rejected'));
  }
}

function clearSoundQueue()
{
  soundQueue.length = 0;
  if (currentSound)
  {
    currentSound.pause();
    currentSound = null;
  }
  soundPlaying = false;
}

function playDiceSound()
{
  playSound('dice.mp3');
}

function playAttackSound(attacker)
{
  playSound(attacker.attackSound);
}

function playDodgeSound()
{
  playSound('dodge.wav');
}

function playAbilitySound(ability)
{
  playSound(ability.sound);
}

function playAllianceScoreSound()
{
  playSound('alliance-score.wav');
}

function playHordeScoreSound()
{
  playSound('horde-score.wav');
}

// -----------------------------------------------------------------------------
// 2. Match setup, respawns, and activation lifecycle
// -----------------------------------------------------------------------------

function reset() {
  openingPass = false;
  turn = 0;
  currentTeam = "horde";
  phaseRemaining = 0;
  round = 1;
  score = { horde: 0, alliance: 0 };
  selected = "";
  activationLocked = false;
  activationPrepared = false;
  activatedThisRound = { horde: [], alliance: [] };
  mode = "";
  pending = null;
  diceRollState = null;
  firstTeam = "horde";
  turnMode = "alternating";
  matchStarted = false;
  lockedOrder = { horde: null, alliance: null };
  openingRollState = {
    hordeRoll: null,
    allianceRoll: null,
    hordeAnimating: false,
    allianceAnimating: false
  };
  $("diceDialog").classList.remove("open");
  document.body.classList.remove("horde-active", "alliance-active");
  over = false;
  logs = [];
  adviceDismissedUnit = "";
  adviceDismissedText = "";

  addLog(L.logs.newGame);
  openOpeningDiceDialog();
  saveGame();
}

function prepareUnitActivation(unit)
{
  if (!unit) return false;

  if (!alive(unit))
  {
    if (!canRespawn(unit)) return false;

    unit.hp = unit.maxHp;
    unit._dead = false;
    clearAllStatuses(unit);
    addLog(L.logs.respawn(unit.name));
    renderBoard();
  }

  unit.usedA = false;
  unit.usedB = false;
  unit.usedOff = false;
  unit.usedDef = false;

  dispatchEffects(unit, 'onActivationStart', { unit: unit });

  return true;
}

function lockSelectedUnit() {
  const unit = active();
  if (!unit) return null;
  if (!activationLocked) {
    if (activatedThisRound[unit.team].includes(unit.id)) return null;
    if (!activationPrepared) {
      if (!prepareUnitActivation(unit)) return null;
      activationPrepared = true;
    }
    activationLocked = true;
    saveGame();
  }
  return unit;
}

function startTurn() {
  if (!matchStarted) return;

  activationLocked = false;
  activationPrepared = false;
  mode = "";
  pending = null;

  // Skip phases with nothing to activate (all units dead in elimination).
  if (isWholeTeamLike() && phaseRemaining <= 0) {
    next();
    return;
  }

  const choices = availableUnits(team());
  if (!choices.length) {
    // Nothing activatable in the current phase — advance.
    next();
    return;
  }

  selected = choices[0].id;
  render();
  whenAnimationsDone(() => renderAdvice());

  if (typeof checkEliminationOver === 'function') checkEliminationOver();
}

function checkEliminationOver() {
  if (!isEliminationMode() || over) return;
  const hordeAlive = roster("horde").some(alive);
  const allianceAlive = roster("alliance").some(alive);
  if (hordeAlive && allianceAlive) return;
  over = true;
  const winner = hordeAlive ? "horde" : "alliance";
  addLog(L.logs.eliminationWin(GAME_DATA.teams[winner].name));
  render();
}

function advanceTurn() {
  turn++;
  phaseRemaining--;

  // Still activations left in this phase.
  if (phaseRemaining > 0) return;

  const nextTeam = enemy(currentTeam);

  // Round ends once both teams have activated all their activatable units.
  if (roundComplete()) {
    if (round === 1 && !isWholeTeamLike()) {
      lockedOrder.horde = [...activatedThisRound.horde];
      lockedOrder.alliance = [...activatedThisRound.alliance];
    }
    round++;
    activatedThisRound = { horde: [], alliance: [] };
  }

  beginTeamPhase(nextTeam);
}

function next() {
  if (!matchStarted || over || diceRollState || openingRollState || mode === "target") return;

  const actingTeam = currentTeam;
  const unit = active();

  if (!unit) {
    phaseRemaining = availableUnits(currentTeam).length;   // re-sync to reality
    advanceTurn();
    activationLocked = false;
    activationPrepared = false;
    startTurn();
    return;
  }

  // Even an activation ended without actions counts for the selected unit.
  if (!activationLocked) {
    if (!activationPrepared) {
      prepareUnitActivation(unit);
      activationPrepared = true;
    }
    activationLocked = true;
  }

  dispatchEffects(unit, 'onActivationEnd', { unit: unit });

  if (!activatedThisRound[actingTeam].includes(unit.id)) {
    activatedThisRound[actingTeam].push(unit.id);
  }

  advanceTurn();

  activationLocked = false;
  activationPrepared = false;
  startTurn();
}

// -----------------------------------------------------------------------------
// Shared healing rules
// Mortal Throw marks a unit with one pending healing block. It does not stack:
// another Mortal Throw leaves the same single-use block in place.
// Any positive HP restoration is blocked once, regardless of the source.
// -----------------------------------------------------------------------------

function restoreHealth(target, requestedAmount, sourceName)
{
  const amount = Math.max(0, Math.min(
    requestedAmount,
    target.maxHp - target.hp
  ));

  if (amount <= 0) return 0;

  const context = {
    type: 'heal',
    amount: amount,
    sourceName: sourceName,
    cancelled: false
  };

  dispatchEffects(target, 'beforeHeal', context);

  if (context.cancelled) return 0;

  target.hp += context.amount;
  return context.amount;
}

// HP transfers (Life Drain and Dark Pact) also restore HP to the recipient.
// If that recipient has Mortal Throw's block, the transfer is prevented and
// the donor keeps their HP; there is no one-sided health loss.

function transferHealth(donor, recipient, requestedAmount, sourceName, donorAmount)
{
  const cost = donorAmount !== undefined ? donorAmount : requestedAmount;
  const gain = requestedAmount;

  const actualCost = Math.max(0, Math.min(cost, donor.hp - 1));
  const actualGain = Math.max(0, Math.min(gain, recipient.maxHp - recipient.hp));

  if (actualCost <= 0 || actualGain <= 0) return 0;

  const context = {
    type: 'heal',
    amount: actualGain,
    sourceName: sourceName,
    cancelled: false
  };

  dispatchEffects(recipient, 'beforeHeal', context);

  if (context.cancelled) return 0;

  donor.hp -= actualCost;
  recipient.hp += context.amount;
  return context.amount;
}

// -----------------------------------------------------------------------------
// 3. Defeats, damage resolution, and defensive status handling
// -----------------------------------------------------------------------------

function kill(killerTeam, victim, killer) {
  if (victim.hp <= 0 && victim._dead) return;

  victim.hp = 0;
  victim._dead = true;
  checkEliminationOver();

  clearEffects(victim);

  addLog(L.logs.defeated(victim.name));

  const creditedTeam = killerTeam || (victim.team ? enemy(victim.team) : null);

  if (creditedTeam) {
    if (killer) killer.medals.kills++;
    score[creditedTeam]++;
    addLog(L.logs.killCount(GAME_DATA.teams[creditedTeam].name, score[creditedTeam]));

    if(creditedTeam == 'alliance')
    {
      setTimeout(() => playAllianceScoreSound(), 1000);
    }
    else if(creditedTeam == 'horde')
    {
      setTimeout(() => playHordeScoreSound(), 1000);
    }
  }
}

// Dodge prevents the next harmful effect and is consumed when it triggers.

// All ordinary damage passes through this function so shields, armor,
// Dodge, Retaliation, and Runes resolve consistently.
// Options: { bypassShield, skipReactions, silent }
//   silent — suppress the generic hitDamage log (the caller logs its own).
function hit(target, amount, source, kind, options)
{
  if (kind === undefined) kind = 'ability';
  if (options === undefined) options = {};
  if (!alive(target)) return 0;

  const context = {
    type: 'damage',
    damage: amount,
    source: source,
    target: target,
    kind: kind,
    cancelled: false,
    bypassShield: options.bypassShield === true,
    dealt: 0
  };

  // Effects may cancel, redirect, or absorb damage.
  dispatchEffects(target, 'beforeDamage', context);

  target = context.target || target;
  amount = context.damage;

  if (context.cancelled || !alive(target) || amount <= 0) return 0;

  const dealt = Math.min(target.hp, amount);
  target.hp -= dealt;
  context.dealt = dealt;

  if (dealt > 0 && !options.silent)
  {
    addLog(L.logs.hitDamage(source.name, dealt, target.name, target.hp, target.maxHp));
  }

  // Post-damage reactions (retaliation, runes, etc.).
  // skipReactions prevents infinite retaliation/runes loops on counter-hits.
  if (!options.skipReactions)
  {
    dispatchEffects(target, 'afterDamage', context);
  }

  if (target.hp <= 0) kill(source ? source.team : null, target, source);

  return dealt;
}

function damage(target, amount, source)
{
  if (!alive(target)) return 0;
  const dealt = Math.min(target.hp, amount);
  target.hp -= dealt;
  if (dealt > 0) addLog(L.logs.damage(dealt, target.name, target.hp, target.maxHp));
  if (target.hp <= 0)
  {
    kill(source ? source.team : null, target, source || null);
  }
  return dealt;
}

// -----------------------------------------------------------------------------
// 4. Target selection and click handling
// -----------------------------------------------------------------------------

function pick(prompt, validIds, onSelect, onSkip = null, abilityId = null, hint = null) {
  mode = "target";
  pending = {
    valid: validIds,
    fn: onSelect,
    onSkip,
    allowSkip: !!onSkip,
    abilityId,
    hint
  };

  $("hint").textContent = prompt
    + (onSkip ? L.prompts.skipOptional : "")
    + L.prompts.tapTarget;
  render();
}

function clickUnit(id) {
  if (!matchStarted || over || diceRollState || openingRollState) return;
  if (!isWholeTeamLike() && lockedOrder[unit.team]) return;
  const unit = U[id];
  if (!unit) return;

  if (mode === "target") {
    if (!pending || !pending.valid.includes(id)) return;
    const onSelect = pending.fn;
    mode = "";
    pending = null;
    onSelect(unit);
    render();
    return;
  }

  if (activationLocked) return;
  if (unit.team !== team()) return;
  if (activatedThisRound[unit.team].includes(unit.id)) return;

  // Whole-team mode: the team picks its own order each phase.
  // Alternating mode: the order is locked after round 1.
  if (turnMode !== "wholeTeam" && lockedOrder[unit.team]) return;

  if (id !== selected) {
    selected = id;
    activationPrepared = false;
  }
  render();
}

// -----------------------------------------------------------------------------
// 5. Ordinary attack action
// -----------------------------------------------------------------------------

function attack() {
  if (!matchStarted || openingRollState || over || diceRollState || mode === "target") return;

  const preview = active();
  if (!preview || (activationLocked && preview.usedA)) return;

  const availableTargets = roster(enemy(team())).filter(alive);
  if (!availableTargets.length) {
    addLog(L.logs.noTargets);
    return;
  }

  // Starting an attack locks the selected unit through target selection and dice resolution.
  const attacker = lockSelectedUnit();
  if (!attacker || attacker.usedA || !alive(attacker)) return;

  pick(L.prompts.enemyAttack, availableTargets.map(unit => unit.id), selectedTarget =>
  {
    const target = resolveAttackTarget(selectedTarget);

    const skipDefense = hasEffect(target, 'bash');
    const attackContext = {
      type: 'attack',
      attackBonus: 0,
      defenseBonus: 0,
      source: attacker,
      target: target
    };

    dispatchEffects(attacker, 'modifyAttack', attackContext);

    attacker.usedA = true;

    openDiceDialog(
      attacker,
      target,
      skipDefense,
      Math.max(0, attackContext.attackBonus || 0),
      Math.max(0, attackContext.defenseBonus || 0)
    );
  });
}

// Open a modal in which the attacker and defender make their own D6 rolls.
// The final damage is not resolved until the user confirms after both rolls.
// Escape dynamic labels before inserting the effect chips into the dialog.
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function diceEffectsFor(unit, role, state)
{
  return collectDicePreviewLabels(unit, role, state);
}

function renderDiceEffects(elementId, unit, role, state) {
  const labels = diceEffectsFor(unit, role, state);
  const target = $(elementId);

  target.innerHTML = labels.length
    ? labels.map(label => `<span class="effect-chip">${escapeHtml(label)}</span>`).join("")
    : `<span class="effect-empty">${L.ui.noEffects}</span>`;
}

function setDicePortrait(imageId, unit) {
  const image = $(imageId);
  image.src = path("characters", unit.icon);
  image.alt = unit.name;
  image.style.visibility = "visible";
  image.onerror = () => {
    image.style.visibility = "hidden";
  };
}

function setImagePortrait(imageId, icon) {
  const image = $(imageId);
  image.src = "icons/" + icon;
  image.style.visibility = "visible";
  image.onerror = () => {
    image.style.visibility = "hidden";
  };
}

function setDiceResult(html) {
  $("diceResult").innerHTML = html;
  $("diceResultMirror").innerHTML = html;
}

function openDiceDialog(attacker, target, skipDefense, attackBonus, defenseBonus = 0) {
  dismissCurrentAdvice();

  diceRollState = {
    attackerId: attacker.id,
    targetId: target.id,
    skipDefense,
    attackBonus,
    attackRoll: null,
    defenseRoll: null,
    attackAnimating: false,
    defenseAnimating: false,
    attackRolled: false,
    defenseRolled: skipDefense,
    defenseBonus: defenseBonus
  };

  $("diceDialogTitle").textContent = L.ui.diceAttackTitle;
  $("attackDicePlayer").textContent = `${GAME_DATA.teams[attacker.team].name} · ${L.ui.attackLabel}`;
  $("attackDiceUnit").textContent = attacker.name;
  $("defenseDicePlayer").textContent = `${GAME_DATA.teams[target.team].name} · ${L.ui.defenseLabel}`;
  $("defenseDiceUnit").textContent = target.name;
  $("attackEffectsTitle").textContent = L.ui.effectsTitle;
  $("defenseEffectsTitle").textContent = L.ui.effectsTitle;

  $("attackDie").textContent = "?";
  $("defenseDie").textContent = skipDefense ? "—" : "?";
  $("defenseDie").classList.toggle("skipped", skipDefense);
  $("diceIntro").textContent = skipDefense
    ? L.ui.shieldBashRollInfo
    : L.ui.diceIntro;

  $("diceDialog").classList.add("open");
  renderDiceDialog();
}

// Rebuild the dice dialog labels after restoring a pending attack from storage.
function restoreDiceDialog() {
  if (!diceRollState) return;

  const attacker = U[diceRollState.attackerId];
  const defender = U[diceRollState.targetId];

  $("diceDialogTitle").textContent = L.ui.diceAttackTitle;
  $("attackDicePlayer").textContent = `${GAME_DATA.teams[attacker.team].name} · ${L.ui.attackLabel}`;
  $("attackDiceUnit").textContent = attacker.name;
  $("defenseDicePlayer").textContent = `${GAME_DATA.teams[defender.team].name} · ${L.ui.defenseLabel}`;
  $("defenseDiceUnit").textContent = defender.name;
  $("attackEffectsTitle").textContent = L.ui.effectsTitle;
  $("defenseEffectsTitle").textContent = L.ui.effectsTitle;
  $("diceIntro").textContent = diceRollState.skipDefense
    ? L.ui.shieldBashRollInfo
    : L.ui.restoredDice;

  $("diceDialog").classList.add("open");
  renderDiceDialog();
}

// Animate one die independently. Its final random result is generated only
// when the animation ends, and each side can roll only once per attack.
function animatePlayerDie(side) {
  if (!diceRollState) return;

  const isAttack = side === "attack";
  const rolledKey = isAttack ? "attackRolled" : "defenseRolled";
  const animatingKey = isAttack ? "attackAnimating" : "defenseAnimating";
  const resultKey = isAttack ? "attackRoll" : "defenseRoll";
  const die = $(isAttack ? "attackDie" : "defenseDie");

  if (diceRollState[rolledKey] || diceRollState[animatingKey]) return;

  $("cancelDiceDialogButton").disabled = true;

  diceRollState[animatingKey] = true;
  renderDiceDialog();
  die.classList.add("rolling");

  const animation = setInterval(() => {
    if (!diceRollState) {
      clearInterval(animation);
      return;
    }
    die.textContent = roll();
  }, 75);

  setTimeout(() => {
    clearInterval(animation);
    if (!diceRollState) return;

    const finalRoll = roll();
    diceRollState[resultKey] = finalRoll;
    diceRollState[rolledKey] = true;
    diceRollState[animatingKey] = false;

    const playerTeam = isAttack
      ? U[diceRollState.attackerId].team
      : U[diceRollState.targetId].team;
    const playerName = GAME_DATA.teams[playerTeam].name;
    addLog(L.logs.diceRoll(playerName, isAttack ? L.ui.attackLabel.toLowerCase() : L.ui.defenseLabel.toLowerCase(), finalRoll));

    playDiceSound();
    renderDiceDialog();
  }, 900);
}

function previewDamage(target, amount, kind) {
  let damage = amount;

  const effects = Array.isArray(target.effects) ? target.effects : [];

  // Mitigation: Dodge always cancels; Invisibility cancels attacks only.
  // Any future mitigation effect that cancels unconditionally is handled by
  // the category check; the invisibility-specific "attacks only" rule is
  // checked by id because it's a per-effect nuance, not a class rule.
  const cancels = effects.some(effect =>
    effect.category === 'mitigation' || effect.category === 'attackMitigation');
  if (cancels) return { dealt: 0, absorbed: amount, cancelled: true };

  // Shields: pool shields hold `remaining`, per-hit stance holds `amount`.
  for (const effect of effects) {
    if (effect.category !== 'shield') continue;

    const pool = effect.data && typeof effect.data.remaining === 'number'
      ? effect.data.remaining
      : null;
    const perHit = effect.data && typeof effect.data.amount === 'number'
      ? effect.data.amount
      : null;

    const capacity = pool !== null ? pool : (perHit !== null ? perHit : 0);
    const absorbed = Math.min(damage, capacity);
    damage -= absorbed;
    if (damage <= 0) break;
  }

  return { dealt: damage, absorbed: amount - damage, cancelled: false };
}

function previewAbilityEffect(target, abilityId, caster, hint) {
  const def = caster && caster.abilities.find(a => a.id === abilityId);
  if (!def) return null;

  const hasHint = hint && typeof hint.amount === 'number';
  const rawAmount = hasHint
    ? hint.amount
    : (typeof def.amount === 'number'
      ? def.amount
      : (Array.isArray(def.amounts) ? def.amounts[0] : null));

  if (rawAmount === null) return null;

  // The hint is already scaled (the handler passes scaledAmount). The
  // fallback (def.amount / amounts[0]) is raw — scale it here.
  const amount = hasHint ? rawAmount : scaledAmount(rawAmount, def);

  const kind = hint && hint.kind ? hint.kind : null;

  if (kind === 'heal' || def.type === 'heal' || def.type === 'regen') {
    const healed = Math.max(0, Math.min(amount, target.maxHp - target.hp));
    return { kind: 'heal', healed, after: target.hp + healed };
  }

  if (kind === 'damage' || kind === null) {
    const bypass = def.bypassShield === true;
    const dealt = bypass
      ? Math.min(target.hp, amount)
      : (previewDamage(target, amount, 'ability').dealt || 0);

    if (dealt > 0) {
      return { kind: 'damage', dealt, after: Math.max(0, target.hp - dealt) };
    }
    return { kind: 'tag', label: L.ui.previewNoEffect || '—' };
  }

  return { kind: 'tag', label: L.ui.previewEffect || 'Эффект' };
}

// Refresh the dice dialog after each player's roll.
function renderDiceDialog() {
  if (openingRollState) {
    renderOpeningDiceDialog();
    return;
  }
  if (!diceRollState) return;

  const state = diceRollState;
  const attackDie = $("attackDie");
  const defenseDie = $("defenseDie");
  const attackButton = $("attackRollButton");
  const defenseButton = $("defenseRollButton");
  const attacker = U[state.attackerId];
  const defender = U[state.targetId];

  const effectiveDefenseRoll = state.defenseRolled && !state.skipDefense
    ? Math.min(6, state.defenseRoll + state.defenseBonus)
    : null;

  $("diceDialogTitle").textContent = L.ui.diceAttackTitle;
  $("attackDicePanel").classList.toggle("horde-facing", attacker.team === "horde");
  $("defenseDicePanel").classList.toggle("horde-facing", defender.team === "horde");
  setDicePortrait("attackDiceIcon", attacker);
  setDicePortrait("defenseDiceIcon", defender);
  $("attackDiceHealth").innerHTML = `
    <div class="bar"><span class="unit-hp-${getHPBarClass(attacker.hp / attacker.maxHp)}" style="width:${100 * attacker.hp / attacker.maxHp}%"></span></div>
    <span class="small">${attacker.hp}/${attacker.maxHp} ${L.ui.hp}</span>
  `;
  $("defenseDiceHealth").innerHTML = `
    <div class="bar"><span class="unit-hp-${getHPBarClass(defender.hp / defender.maxHp)}" style="width:${100 * defender.hp / defender.maxHp}%"></span></div>
    <span class="small">${defender.hp}/${defender.maxHp} ${L.ui.hp}</span>
  `;
  $("attackEffectsTitle").textContent = L.ui.effectsTitle;
  $("defenseEffectsTitle").textContent = L.ui.effectsTitle;
  $("attackDiceEffects").style.display = "";
  $("defenseDiceEffects").style.display = "";
  renderDiceEffects("attackDiceEffects", attacker, "attacker", state);
  renderDiceEffects("defenseDiceEffects", defender, "defender", state);

  attackDie.textContent = state.attackAnimating
    ? attackDie.textContent
    : (state.attackRoll ?? "?");

  // Always display the raw defense die result.
  defenseDie.textContent = state.skipDefense
    ? "—"
    : (state.defenseAnimating
        ? defenseDie.textContent
        : (state.defenseRoll ?? "?"));

  attackDie.classList.toggle("rolling", state.attackAnimating);
  defenseDie.classList.toggle("rolling", state.defenseAnimating);
  defenseDie.classList.toggle("skipped", state.skipDefense);

  attackButton.disabled = state.attackRolled || state.attackAnimating;
  attackButton.classList.toggle("rolled", state.attackRolled);
  attackButton.textContent = state.attackAnimating
    ? L.ui.rolling
    : state.attackRolled
      ? L.ui.result(state.attackRoll)
      : L.ui.rollingFor(GAME_DATA.teams[attacker.team].name);

  defenseButton.disabled = state.skipDefense || state.defenseRolled || state.defenseAnimating;
  defenseButton.classList.toggle("rolled", state.defenseRolled && !state.skipDefense);
  defenseButton.textContent = state.skipDefense
    ? L.ui.defenseSkipped
    : state.defenseAnimating
      ? L.ui.rolling
      : state.defenseRolled
        ? L.ui.result(state.defenseRoll)
        : L.ui.rollingFor(GAME_DATA.teams[defender.team].name);

  const bothComplete = state.attackRolled && state.defenseRolled;
  const attackDamagePreview = state.attackRolled
    ? GAME_DATA.settings.attack[state.attackRoll]
    : null;

  $("attackMirrorResult").textContent = state.attackRolled
    ? `${L.ui.attackDamage}: ${attackDamagePreview}`
    : L.ui.waitingAttack(GAME_DATA.teams[attacker.team].name);

  $("defenseMirrorResult").textContent = state.defenseRolled
    ? state.skipDefense
    ? L.ui.defenseSkipped
    : `${L.ui.defenseReduction}: −${GAME_DATA.settings.defense[effectiveDefenseRoll]}`
  : L.ui.waitingDefense(GAME_DATA.teams[defender.team].name);

  $("diceResolveButton").disabled = !bothComplete;
  $("diceResolveButton").textContent = L.ui.applyResult;
  $("cancelDiceDialogButton").textContent = L.ui.cancelAttack;

    if (!state.attackRolled) {
    $("diceStatus").textContent = L.ui.waitingAttack(GAME_DATA.teams[attacker.team].name);
  } else if (!state.defenseRolled) {
    $("diceStatus").textContent = L.ui.waitingDefense(GAME_DATA.teams[defender.team].name);
  } else {
    $("diceStatus").textContent = L.ui.bothRolled;
  }

  // Cancel is only allowed before anyone has rolled a die.
  const anyRollStarted = state.attackRolled || state.defenseRolled
    || state.attackAnimating || state.defenseAnimating;

  $("cancelDiceDialogButton").disabled = anyRollStarted;

  if (bothComplete) {
    const attackDamage = GAME_DATA.settings.attack[state.attackRoll];
    const defenseReduction = state.skipDefense
      ? 0
      : GAME_DATA.settings.defense[effectiveDefenseRoll];

    const rawDamage = Math.max(0, attackDamage - defenseReduction) + state.attackBonus;
    const actualDamage = previewDamage(defender, rawDamage, 'attack');

    const attackNote = ` (бросок ${state.attackRoll})`;
    const defenseNote = state.skipDefense
      ? ""
      : state.defenseBonus
        ? ` (бросок ${state.defenseRoll} + ${state.defenseBonus} = ${effectiveDefenseRoll})`
        : ` (бросок ${state.defenseRoll})`;

    setDiceResult(
      `${L.ui.attackDamage}: ${attackDamage}${attackNote} · ${L.ui.defenseReduction}: −${defenseReduction}${defenseNote}`
      + (state.attackBonus ? ` · ${L.effects.attackBonus(state.attackBonus)}` : "")
      + `<span class="result-total">${L.ui.totalDamage(actualDamage.dealt)}</span>`
    );
  } else {
    setDiceResult("");
  }

  saveGame();
}

// Close only when the user confirms. Until then both dice and their results
// remain visible to both players in the shared hot-seat dialog.
function resolveDiceAttack() {
  if (!diceRollState || !diceRollState.attackRolled || !diceRollState.defenseRolled) return;

  const state = diceRollState;
  const attacker = U[state.attackerId];
  const target = U[state.targetId];
  if (!attacker || !target) return;

  const attackRoll = state.attackRoll;
  const defenseRoll = state.skipDefense ? null : Math.min(6, state.defenseRoll + state.defenseBonus);
  const rawDamage = GAME_DATA.settings.attack[attackRoll];
  const damageReduction = state.skipDefense
    ? 0
    : GAME_DATA.settings.defense[defenseRoll];

  $("diceDialog").classList.remove("open");
  diceRollState = null;

  addLog(
    L.logs.attackRoll(attacker.name, attackRoll, rawDamage)
    + `${state.skipDefense ? L.logs.defenseSkipped : L.logs.defenseRoll(`D6 ${defenseRoll} (-${damageReduction})`)}`
  );

  const resultingDamage = Math.max(0, rawDamage - damageReduction) + state.attackBonus;
  const dealt = hit(target, resultingDamage, attacker, 'attack');

  if (dealt > 0)
  {
    playAttackSound(attacker);
  }
  else
  {
    playDodgeSound();
  }

  // Let attacker effects react (haste extra attack, slow consumption, etc.).
  dispatchEffects(attacker, 'afterAttack', {
    attacker: attacker,
    target: target,
    damage: resultingDamage,
    dealt: dealt
  });

  if (state.skipDefense)
  {
    dispatchEffects(target, 'afterDefenseSkipped', { target: target });
  }

  render();
}


// -----------------------------------------------------------------------------
// Opening roll: both teams roll before the first activation. A tie means both
// teams reroll. The winning team determines the first side in the turn sequence.
// -----------------------------------------------------------------------------


function setTurnMode(mode) {
  turnMode = mode === "wholeTeam" ? "wholeTeam" : mode === "elimination" ? "elimination" : "alternating";

  const alt = $("modeAlternating");
  const whole = $("modeWholeTeam");
  const elim = $("modeElimination");
  if (alt) alt.classList.toggle("active", turnMode === "alternating");
  if (whole) whole.classList.toggle("active", turnMode === "wholeTeam");
  if (elim) elim.classList.toggle("active", turnMode === "elimination");

  renderTurnModeLabel();
}

function setOpeningDiceResult(html) {
  $("openingDiceResult").innerHTML = html;
}

function openOpeningDiceDialog() {
  if (!openingRollState) {
    openingRollState = { hordeRoll: null, allianceRoll: null, hordeAnimating: false, allianceAnimating: false };
  }
  applyHpModifier(hpModifier);
  setTurnMode(turnMode);
  $("openingDiceDialog").classList.add("open");
  renderOpeningDiceDialog();
}

function renderOpeningDiceDialog() {
  if (!openingRollState) return;

  const state = openingRollState;

  $("openingDiceDialogTitle").textContent = L.ui.openingTitle;
  $("openingDiceIntro").textContent = L.ui.openingIntro;
  $("openingAttackDicePanel").classList.toggle("horde-facing", true);
  $("openingDefenseDicePanel").classList.toggle("horde-facing", false);

  $("openingAttackDicePlayer").textContent = L.ui.openingHorde;
  $("openingAttackDiceUnit").textContent = L.teams.horde;
  $("openingDefenseDicePlayer").textContent = L.ui.openingAlliance;
  $("openingDefenseDiceUnit").textContent = L.teams.alliance;
  setImagePortrait("openingAttackDiceIcon", "horde.png");
  setImagePortrait("openingDefenseDiceIcon", "alliance.png");


  $("openingAttackDie").textContent = state.hordeAnimating ? $("openingAttackDie").textContent : (state.hordeRoll ?? "?");
  $("openingDefenseDie").textContent = state.allianceAnimating ? $("openingDefenseDie").textContent : (state.allianceRoll ?? "?");
  $("openingAttackDie").classList.toggle("rolling", state.hordeAnimating);
  $("openingDefenseDie").classList.toggle("rolling", state.allianceAnimating);
  $("openingAttackDie").classList.remove("skipped");
  $("openingDefenseDie").classList.remove("skipped");

  $("openingAttackRollButton").disabled = state.hordeRoll !== null || state.hordeAnimating;
  $("openingDefenseRollButton").disabled = state.allianceRoll !== null || state.allianceAnimating;
  $("openingAttackRollButton").textContent = state.hordeAnimating
    ? L.ui.rolling
    : state.hordeRoll !== null
      ? L.ui.result(state.hordeRoll)
      : L.ui.rollHorde;
  $("openingDefenseRollButton").textContent = state.allianceAnimating
    ? L.ui.rolling
    : state.allianceRoll !== null
      ? L.ui.result(state.allianceRoll)
      : L.ui.rollAlliance;

  const bothComplete = state.hordeRoll !== null && state.allianceRoll !== null;
  const tied = bothComplete && state.hordeRoll === state.allianceRoll;

  $("openingDiceResolveButton").disabled = !bothComplete;
  $("openingDiceResolveButton").textContent = tied
    ? L.ui.rerollOpening
    : bothComplete
      ? (state.hordeRoll > state.allianceRoll ? L.ui.startWithHorde : L.ui.startWithAlliance)
      : L.ui.applyResult;

  $("openingDicePassButton").disabled = !bothComplete || tied;
  $("openingDicePassButton").textContent = bothComplete && !tied ? L.ui.passOpening(state.hordeRoll > state.allianceRoll ? L.teams.alliance : L.teams.horde) : L.ui.passPending;

  if (tied) {
    $("openingDiceStatus").textContent = L.ui.openingTie;
    setOpeningDiceResult(`<span class="result-total">${state.hordeRoll} : ${state.allianceRoll}</span>`);
  } else if (bothComplete) {
    const winningTeam = state.hordeRoll > state.allianceRoll ? L.teams.horde : L.teams.alliance;
    $("openingDiceStatus").textContent = L.ui.openingWinner(winningTeam);
    setOpeningDiceResult(`<span class="result-total">${state.hordeRoll} : ${state.allianceRoll}</span>`);
  } else if (state.hordeRoll === null) {
    $("openingDiceStatus").textContent = L.ui.openingWaitingHorde;
    setOpeningDiceResult("");
  } else {
    $("openingDiceStatus").textContent = L.ui.openingWaitingAlliance;
    setOpeningDiceResult(`<span class="result-total">${state.hordeRoll} : ?</span>`);
  }

  saveGame();
}

function animateOpeningDie(teamId) {
  if (!openingRollState) return;

  const isHorde = teamId === "horde";
  const rollKey = isHorde ? "hordeRoll" : "allianceRoll";
  const animatingKey = isHorde ? "hordeAnimating" : "allianceAnimating";
  const die = $(isHorde ? "openingAttackDie" : "openingDefenseDie");

  if (openingRollState[rollKey] !== null || openingRollState[animatingKey]) return;

  openingRollState[animatingKey] = true;
  renderOpeningDiceDialog();

  const interval = setInterval(() => {
    if (!openingRollState) {
      clearInterval(interval);
      return;
    }
    die.textContent = roll();
  }, 75);

  setTimeout(() => {
    clearInterval(interval);
    if (!openingRollState) return;
    openingRollState[rollKey] = roll();
    openingRollState[animatingKey] = false;
    addLog(L.logs.diceRoll(teamId === "horde" ? L.teams.horde : L.teams.alliance, "D6", openingRollState[rollKey]));
    
    playDiceSound();
    renderOpeningDiceDialog();
  }, 900);
}

function resolveOpeningRoll(pass) {
  if (!openingRollState) return;
  const { hordeRoll, allianceRoll } = openingRollState;
  if (hordeRoll === null || allianceRoll === null) return;

  if (hordeRoll === allianceRoll) {
    openingRollState.hordeRoll = null;
    openingRollState.allianceRoll = null;
    renderOpeningDiceDialog();
    return;
  }

  hpModifier = clampHpModifier($("hpModifier") ? $("hpModifier").value : hpModifier);
  initializeUnits();

  const winner = hordeRoll > allianceRoll ? "horde" : "alliance";
  firstTeam = pass === true
    ? (winner === "horde" ? "alliance" : "horde")
    : winner;

  beginTeamPhase(firstTeam);
  matchStarted = true;
  openingRollState = null;
  $("openingDiceDialog").classList.remove("open");

  addLog(L.logs.firstTurn(L.teams[firstTeam]));
  startTurn();
  saveGame();
}

function cancelPendingAction() {
  if (mode !== "target" || !pending) return false;

  mode = "";
  pending = null;

  // If the unit hasn't committed any action yet, release the activation lock.
  const unit = active();
  if (unit && activationLocked && !unit.usedA && !unit.usedB && !unit.usedOff && !unit.usedDef) {
    activationLocked = false;
    activationPrepared = false;
  }

  render();
  return true;
}

function ability(id) {
  if (!matchStarted || openingRollState || over) return;

  if (mode === "target" && pending && pending.abilityId) {
    if (pending.abilityId === id) {
      cancelPendingAction();
      return;
    }
    mode = "";
    pending = null;
  } else if (mode === "target") {
    return;
  }

  let caster = active();
  if (!caster) return;

  const definition = caster.abilities.find(item => item.id === id);
  if (!definition || (hasEffect(caster, 'silence') && alive(caster))) return;
  if (activationLocked && abilitySlotUsed(caster, definition)) return;

  const handler = ABILITY_HANDLERS[id];
  if (!handler) {
    addLog(L.logs.abilityMissing(definition.name));
    return;
  }

  caster = lockSelectedUnit();
  if (!caster || !alive(caster) || hasEffect(caster, 'silence') || abilitySlotUsed(caster, definition)) return;

  const allies = roster(caster.team).filter(alive);
  const enemies = roster(enemy(caster.team)).filter(alive);

  const finish = () => {
    abilitySlotMarkUsed(caster, definition);
    dispatchEffects(caster, 'onAbilityUse', { caster: caster });
    render();
    playAbilitySound(definition);
  };

  const selectTarget = (prompt, targets, onSelect, onSkip = null, allowEmpty = false, hint = null) => {
    if (!targets.length)
    {
      if (allowEmpty)
      {
        addLog(L.logs.noValidTargets);
        mode = "";
        pending = null;
        render();
        return;
      }
      addLog(L.logs.noTargets);
      finish();
      return;
    }
    pick(prompt, targets.map(u => u.id), onSelect, onSkip, id, hint);
  };

  handler({ caster, definition, allies, enemies, finish, selectTarget });
}

function abilityClass(definition) {
  return definition.class === 'defensive' ? 'defensive' : 'offensive';
}

function abilitySlotUsed(unit, definition) {
  if (!isDualAbilityMode()) return unit.usedB;
  return abilityClass(definition) === 'defensive' ? unit.usedDef : unit.usedOff;
}

function abilitySlotMarkUsed(unit, definition) {
  unit.usedB = true;
  if (!isDualAbilityMode()) return;
  if (abilityClass(definition) === 'defensive') unit.usedDef = true;
  else unit.usedOff = true;
}

// -----------------------------------------------------------------------------
// 8. Board and action-panel rendering
// -----------------------------------------------------------------------------

function getHPBarClass(value) {
  if(value > 0.7)
  {
    return 'high';
  }
  else if(value > 0.3)
  {
    return 'normal';
  }
  else
  {
    return 'low';
  }
}

function renderStatusEffects(unit)
{
  const chips = collectEffectRenders(unit);

  return chips.map(chip =>
  {
    const icon = chip.icon
      ? `<img class="status-icon" src="${path('abilities', chip.icon)}" alt="" onerror="this.style.display='none'">`
      : `<span class="status-icon">✓</span>`;

    const kindClass = chip.kind === 'negative'
      ? 'status-effect-negative'
      : chip.kind === 'positive'
        ? 'status-effect-positive'
        : '';

    return `<span class="status-effect ${kindClass}" title="${escapeHtml(chip.label)}">${icon}<span>${escapeHtml(chip.label)}</span></span>`;
  }).join('');
}

let adviceRenderScheduled = false;
function scheduleAdviceRender() {
  if (adviceRenderScheduled) return;
  adviceRenderScheduled = true;
  requestAnimationFrame(() => {
    adviceRenderScheduled = false;
    renderAdvice();
  });
}

function renderAdvice() {
  const bubble = $("adviceBubble");
  if (!bubble) return;

  const hide = () => {
    bubble.style.display = "none";
    bubble.classList.remove("fading");
    if (adviceFadeTimer) { clearTimeout(adviceFadeTimer); adviceFadeTimer = null; }
  };
  
  bubble.onclick = () => dismissAdvice();
  
  if (!matchStarted || over) { hide(); return; }
  if (isAnyDialogOpen()) { hide(); return; }

  const toggle = $("adviceToggle");
  if (toggle && !toggle.checked) { hide(); return; }

  const unit = active();
  if (!unit) { hide(); return; }

  const text = getAdvice(unit);
  if (!text) { hide(); return; }

  if (adviceDismissedUnit === unit.id && adviceDismissedText === text) {
    hide();
    return;
  }

  const card = document.querySelector(`.unit[data-id="${unit.id}"]`);
  if (!card) { hide(); return; }

  // Is the bubble already showing this exact advice?
  const alreadyShowing =
    bubble.style.display === "block" &&
    bubble.dataset.currentUnit === unit.id &&
    bubble.dataset.currentText === text;

  if (!alreadyShowing) {
    // New advice — set the content, clear the fade, start the timer.
    bubble.classList.remove("fading");
    bubble.innerHTML = `<span class="advice-text">${escapeHtml(text)}</span>`;
    bubble.dataset.currentUnit = unit.id;
    bubble.dataset.currentText = text;
    bubble.style.opacity = "";

    if (adviceFadeTimer) { clearTimeout(adviceFadeTimer); adviceFadeTimer = null; }

    // Reading time: ~50ms per character, clamped to [2.5s, 8s].
    const duration = Math.max(2500, Math.min(8000, text.length * 100));
    adviceFadeTimer = setTimeout(() => {
      dismissAdvice(unit.id, text);
    }, duration);
  }

  bubble.style.display = "block";
  // bubble.classList.toggle("horde-facing", unit.team === "horde");

  // (positioning code as before)

  const rect = card.getBoundingClientRect();
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;
  const viewportLeft = scrollX;
  const viewportRight = scrollX + window.innerWidth;
  const margin = 8;

  const unitCenterX = rect.left + rect.width / 2 + scrollX;

  const bubbleWidth = bubble.offsetWidth;
  let bubbleLeft = unitCenterX - bubbleWidth / 2;
  bubbleLeft = Math.max(viewportLeft + margin, bubbleLeft);
  bubbleLeft = Math.min(viewportRight - bubbleWidth - margin, bubbleLeft);

  bubble.style.left = `${bubbleLeft}px`;

  const tailLeft = unitCenterX - bubbleLeft;
  bubble.style.setProperty("--tail-left", `${tailLeft}px`);

  const bubbleHeight = bubble.offsetHeight;
  const aboveY = rect.top + scrollY - 8;
  const belowY = rect.bottom + scrollY + 8;
  const minTop = 40;

  if (aboveY - bubbleHeight < minTop) {
    bubble.classList.add("below");
    bubble.style.top = `${belowY}px`;
  } else {
    bubble.classList.remove("below");
    bubble.style.top = `${aboveY}px`;
  }
}

function dismissAdvice(unitId, text) {
  const bubble = $("adviceBubble");
  if (!bubble) return;

  adviceDismissedUnit = unitId;
  adviceDismissedText = text;

  bubble.classList.add("fading");
  setTimeout(() => {
    // Only hide if it's still fading (i.e. wasn't replaced by a new advice).
    if (bubble.classList.contains("fading")) {
      bubble.style.display = "none";
      bubble.classList.remove("fading");
    }
  }, 350);
  adviceFadeTimer = null;
}

function dismissCurrentAdvice() {
  if (!matchStarted) return;
  if (!U || Object.keys(U).length === 0) return;

  const unit = active();
  if (!unit) return;

  const text = getAdvice(unit);
  if (!text) return;

  dismissAdvice(unit.id, text);
}

function trackAdviceUntilStable(maxMs = 2000) {
  const start = performance.now();
  let lastKey = null;
  let stableFrames = 0;

  function step() {
    if (!matchStarted) return;
    renderAdvice();

    const unit = active();
    const card = unit ? document.querySelector(`.unit[data-id="${unit.id}"]`) : null;
    if (card) {
      const r = card.getBoundingClientRect();
      const key = `${r.left},${r.top},${r.width},${r.height}`;
      if (key === lastKey) {
        stableFrames++;
      } else {
        stableFrames = 0;
        lastKey = key;
      }
      if (stableFrames >= 5) return;
    }

    if (performance.now() - start < maxMs) {
      requestAnimationFrame(step);
    }
  }
  requestAnimationFrame(step);
}

function renderTurnModeLabel() {
  const el = $("turnModeLabel");
  if (!el) return;
  const name = turnMode === "wholeTeam"
    ? L.ui.modeWholeTeamLabel
    : turnMode === "elimination"
      ? L.ui.modeEliminationLabel
      : L.ui.modeAlternatingLabel;
  el.textContent = L.ui.turnModeLabel(name);
}

function renderBoard() {
  const currentTeam = team();
  const lockedUnit = activationLocked ? active() : null;
  const adviceOn = isAdviceOn();
  const bestTargetId = (adviceOn && mode === "target" && pending && pending.valid.length > 1)
    ? getBestTargetId(pending.valid)
    : null;

  for (const teamId of order) {
    const board = $(teamId);

    const markup = roster(teamId).map(unit => {
      const unavailable = activatedThisRound[teamId].includes(unit.id);

      // Turn order number — shown when the team's order is locked (after
      // round 1). Position is 1-based index in the locked order.
      if (lockedOrder[teamId]) {
        orderPos = lockedOrder[teamId].indexOf(unit.id);
      } else if (activatedThisRound[teamId].includes(unit.id)) {
        orderPos = activatedThisRound[teamId].indexOf(unit.id);
      }

      let orderNumber = null;

      if (!isWholeTeamLike())
      {
        let orderPos = -1;

        if (lockedOrder[teamId]) {
          orderPos = lockedOrder[teamId].indexOf(unit.id);
        } else if (activatedThisRound[teamId].includes(unit.id)) {
          orderPos = activatedThisRound[teamId].indexOf(unit.id);
        }
        
        orderNumber = orderPos >= 0 ? orderPos + 1 : null;
      }

      const tick = unavailable ? `<span class="acted-tick" title="${escapeHtml(L.ui.unitUsedThisRound)}">✓</span>` : "";
      const previewing = mode === "target" && pending && pending.abilityId;
      const caster = previewing ? active() : null;

      // inside the unit map:
      let pv = null;
      if (previewing && pending.valid.includes(unit.id)) {
        pv = previewAbilityEffect(unit, pending.abilityId, caster, pending.hint);
      }

      const hpPct = 100 * unit.hp / unit.maxHp;
      let hpLabel = `${unit.hp}/${unit.maxHp} ${L.ui.hp}`;
      let barHtml = `<div class="bar"><span class="unit-hp-${getHPBarClass(unit.hp / unit.maxHp)}" style="width:${hpPct}%"></span></div>`;

      if (pv && pv.kind === 'damage' && pv.dealt > 0) {
        const afterPct = 100 * pv.after / unit.maxHp;
        hpLabel = `${unit.hp}/${unit.maxHp} → <span class="hp-preview">${pv.after}/${unit.maxHp}</span> ${L.ui.hp}`;
        barHtml = `
        <div class="bar bar-with-preview">
          <span class="unit-hp-${getHPBarClass(pv.after / unit.maxHp)} bar-preview-fill" style="width:${afterPct}%"></span>
          <span class="bar-lost-fill" style="left:${afterPct}%; width:${hpPct - afterPct}%"></span>
        </div>`;
      }
      else if (pv && pv.kind === 'heal' && pv.healed > 0) {
        const afterPct = 100 * pv.after / unit.maxHp;
        hpLabel = `${unit.hp}/${unit.maxHp} → <span class="hp-preview">${pv.after}/${unit.maxHp}</span> ${L.ui.hp}`;
        barHtml = `
        <div class="bar bar-with-preview">
          <span class="unit-hp-${getHPBarClass(unit.hp / unit.maxHp)} bar-actual-fill" style="width:${hpPct}%"></span>
          <span class="bar-heal-fill" style="left:${hpPct}%; width:${afterPct - hpPct}%"></span>
        </div>`;
      }
      else if (pv && pv.kind === 'tag') {
        hpLabel = `${unit.hp}/${unit.maxHp} ${L.ui.hp} <span class="hp-preview-tag">${escapeHtml(pv.label)}</span>`;
      }

      return `
        <div class="unit ${alive(unit) ? "" : "dead"} ${unavailable ? "unavailable" : ""}" data-id="${unit.id}">
          <img class="unit-icon" src="${path("characters", unit.icon)}" alt=""
              onerror="this.style.display='none'">
          <b>${unit.name}${tick}</b>
          <span class="small">
          <span class="medal kill-medals">☠️ ${unit.medals.kills}</span>
            <span class="medal help-medals">⭐ ${unit.medals.help}</span>
            ${orderNumber ? `</span> <span class="order-number">${orderNumber}</span>` : ""}
          <!--<div class="bar"><span class="unit-hp-${getHPBarClass(unit.hp / unit.maxHp)}" style="width:${100 * unit.hp / unit.maxHp}%"></span></div>
          <span class="small">${unit.hp}/${unit.maxHp} ${L.ui.hp} ${alive(unit) ? "" : L.ui.deadUnit}</span>-->
          ${barHtml} ${hpLabel}
          <div class="tags">${renderStatusEffects(unit)}</div>
        </div>
      `;
    }).join("");

    // Rebuild cards only when their data changes; selection only toggles classes.
    if (board.dataset.renderedMarkup !== markup) {
      board.innerHTML = markup;
      board.dataset.renderedMarkup = markup;

      board.querySelectorAll(".unit").forEach(element => {
        element.onclick = () => clickUnit(element.dataset.id);
      });
    }

    board.querySelectorAll(".unit").forEach(element => {
      const id = element.dataset.id;
      const unavailable = activatedThisRound[teamId].includes(id);
      const targetable = mode === "target" && pending && pending.valid.includes(id);

      element.classList.toggle("selected", selected === id);
      element.classList.toggle("active", lockedUnit?.id === id && !over);
      element.classList.toggle("unavailable", teamId === currentTeam && unavailable);
      element.classList.toggle("targetable", targetable);
      element.classList.toggle("targetable-best", targetable && id === bestTargetId);
    });
  }
}

function render() {
  if (!matchStarted) return;
  const unit = active();
  const unitAlive = unit ? alive(unit) : false;

  document.body.classList.toggle("horde-active", team() === "horde");
  document.body.classList.toggle("alliance-active", team() === "alliance");

  renderTurnModeLabel();

  $("turn").textContent = over
    ? L.ui.gameOver
    : L.ui.turnLabel(GAME_DATA.teams[team()].name);
  $("round").textContent = unit
    ? L.ui.roundLabel(round, unit.name)
    : L.ui.roundLabel(round, "—");

  $("hs").textContent = score.horde;
  $("as").textContent = score.alliance;

  renderBoard();

  const selectedUnit = U[selected];
  $("selected").innerHTML = selectedUnit
    ? `
      <div class="selected-unit">
        <img class="selected-unit-icon" src="${path("characters", selectedUnit.icon)}" alt=""
            onerror="this.style.display='none'">
        <div class="selected-unit-info">
          <b>${selectedUnit.name}</b>
          <div class="bar"><span class="unit-hp-${getHPBarClass(selectedUnit.hp / selectedUnit.maxHp)}" style="width:${100 * selectedUnit.hp / selectedUnit.maxHp}%"></span></div>
          <div class="muted">${L.ui.unitHealth(GAME_DATA.teams[selectedUnit.team].name, selectedUnit.hp, selectedUnit.maxHp)}</div>
        </div>
      </div>
    `
    : L.ui.chooseUnit;

  if (unit) {
    const attackUsed = activationLocked && unit.usedA;
    const actionUnitAlive = activationLocked ? unitAlive : true;

    $("abilities").innerHTML = unit.abilities.map(definition => {
      const description = typeof definition.desc === 'function'
        ? definition.desc(definition)
        : definition.desc;

      const cls = abilityClass(definition);
      const clsIcon = cls === 'defensive' ? '🛡️' : '⚔️';

      const slotUsed = activationLocked && abilitySlotUsed(unit, definition);
      const silenced = hasEffect(unit, 'silence') && alive(unit);
      const chosen = mode === "target" && pending?.abilityId === definition.id;

      return `
        <button class="ability ${chosen ? "chosen" : ""} ability-${cls}" data-ab="${definition.id}"
          ${over || (slotUsed && !chosen) || silenced || !actionUnitAlive ? "disabled" : ""}>
          <img src="${path("abilities", definition.icon)}"
              onerror="this.style.visibility='hidden'">
          <span><b>${definition.name} <span class="ability-class-icon">${clsIcon}</span></b><small>${description}</small></span>
        </button>
      `;
    }).join("");

    document.querySelectorAll("[data-ab]").forEach(button => {
      button.onclick = () => ability(button.dataset.ab);
    });

    $("attack").disabled = over || attackUsed || !actionUnitAlive;
    $("hint").textContent = activationLocked
      ? L.ui.unitLockedHint(unit.name)
      : L.ui.chooseUnitActivation;
  } else {
    $("abilities").innerHTML = "";
    $("attack").disabled = true;
    $("hint").textContent = L.ui.chooseUnitActivation;
  }

  $("end").disabled = over || !!diceRollState || mode === "target";

  const cancelAbilityControl = $("cancelAbilityControl");
  const cancelAbilityButton = $("cancelAbility");
  const canCancel = mode === "target" && pending;

  cancelAbilityControl.style.display = canCancel ? "flex" : "none";
  cancelAbilityButton.textContent = pending && pending.abilityId
    ? L.ui.cancelAbility
    : L.ui.cancelAttack;
  cancelAbilityButton.onclick = () => {
    cancelPendingAction();
  };

  if (mode === "target") {
    $("hint").innerHTML = `${L.ui.chooseHighlightedTarget}${
      pending && pending.allowSkip ? ` <button id="skipTarget">${L.ui.skipTarget}</button>` : ""
    }`;

    const skipButton = $("skipTarget");
    if (skipButton) {
      skipButton.onclick = () => {
        const onSkip = pending && pending.onSkip;
        mode = "";
        pending = null;

        if (onSkip) onSkip();
        else render();
      };
    }
  }

  scheduleAdviceRender();

  saveGame();
}

// -----------------------------------------------------------------------------
// 9. Modal dialogs, UI event handlers, and initial game launch
// -----------------------------------------------------------------------------

function modal(title, body, buttons) {
  dismissCurrentAdvice();
  $("mt").textContent = title;
  $("mb").textContent = body;
  $("mbuttons").innerHTML = buttons
    .map((button, index) => `<button data-m="${index}">${button.label}</button>`)
    .join("");

  $("modal").style.display = "flex";

  buttons.forEach((button, index) => {
    $("mbuttons").children[index].onclick = () => {
      $("modal").style.display = "none";
      button.fn();
    };
  });
}

function applyLanguage() {
  document.title = L.documentTitle;
  const labels = {
    hpModifierLabel: L.ui.hpModifierLabel,
    tableModeLabel: L.ui.tabletMode,
    adviceToggleLabel: L.ui.adviceToggle,
    soundToggleLabel: L.ui.soundToggle,
    hordeScoreLabel: L.ui.hordeScore,
    allianceScoreLabel: L.ui.allianceScore,
    hordeHeading: L.ui.hordeHeading,
    allianceHeading: L.ui.allianceHeading,
    gameInstructions: L.ui.instructions,
    selectedUnitLabel: L.ui.selectedUnit,
    actionsLabel: L.ui.actions,
    attack: L.ui.normalAttack,
    end: L.ui.endTurn,
    combatLogLabel: L.ui.combatLog,
    logDialogButton: L.ui.openLog,
    new: L.ui.newGame,
    rules: L.ui.rules,
    diceDialogTitle: L.ui.diceAttackTitle,
    diceIntro: L.ui.diceIntro,
    attackRollButton: L.ui.rollAttack,
    defenseRollButton: L.ui.rollDefense,
    diceResolveButton: L.ui.applyResult,
    modeAlternating: L.ui.modeAlternatingLabel,
    modeWholeTeam: L.ui.modeWholeTeamLabel,
    modeElimination: L.ui.modeEliminationLabel,
    logDialogTitle: L.ui.logDialogTitle,
    closeLogDialog: L.ui.close,
    cancelAbility: L.ui.cancelAbility
  };

  for (const [id, value] of Object.entries(labels)) {
    if ($(id)) $(id).textContent = value;
  }

  $("attackDicePanel").setAttribute("aria-label", L.ui.attackLabel);
  $("defenseDicePanel").setAttribute("aria-label", L.ui.defenseLabel);
}

// Tabletop layout toggle and combat-log dialog.
// $("tableMode").onchange = event => {
//   document.body.classList.toggle("table-mode", event.target.checked);
//   if (openingRollState) renderOpeningDiceDialog();
//   else if (diceRollState) renderDiceDialog();
//   setTimeout(renderAdvice, 700);
//   saveGame();
// };

$("versionLabel").textContent = L.ui.version(version);

$("adviceToggle").onchange = () => {
  renderAdvice();
  saveGame();
};

$("soundToggle").onchange = () => {
  saveGame();
};

$("logDialogButton").onclick = () => {
  dismissCurrentAdvice();
  $("logDialogContent").innerHTML = $("log").innerHTML;
  $("logDialog").classList.add("open");
};

$("closeLogDialog").onclick = () => $("logDialog").classList.remove("open");

$("logDialog").onclick = event => {
  if (event.target === $("logDialog")) {
    $("logDialog").classList.remove("open");
  }
};

// Dice buttons serve the opening roll before a match and attack/defence rolls
// during play. The final confirmation button follows the same mode switch.
$("attackRollButton").onclick = () => animatePlayerDie("attack");
$("openingAttackRollButton").onclick = () => animateOpeningDie("horde");
$("defenseRollButton").onclick = () => animatePlayerDie("defense");
$("openingDefenseRollButton").onclick = () => animateOpeningDie("alliance");
$("diceResolveButton").onclick = () => resolveDiceAttack();
$("modeAlternating").onclick = () => setTurnMode("alternating");
$("modeWholeTeam").onclick = () => setTurnMode("wholeTeam");
$("modeElimination").onclick = () => setTurnMode("elimination");
$("openingDiceResolveButton").onclick = () => resolveOpeningRoll();
$("openingDicePassButton").onclick = () => resolveOpeningRoll(true);
if ($("hpModifier")) {
  $("hpModifier").addEventListener("change", event => applyHpModifier(event.target.value));
}

$("cancelDiceDialogButton").onclick = () => {
  if (!diceRollState) return;
  const attacker = U[diceRollState.attackerId];
  if (attacker) attacker.usedA = false;
  diceRollState = null;
  if (attacker && !attacker.usedB) {
    activationLocked = false;
  }
  $("diceDialog").classList.remove("open");
  mode = "";
  pending = null;
  render();
};

$("diceDialog").onclick = event => {
  if (event.target === $("diceDialog")) $("cancelDiceDialogButton").click();
};

// Main gameplay controls.
$("attack").onclick = attack;
$("end").onclick = next;

$("new").onclick = () => modal(
  L.modal.newGameTitle,
  L.modal.newGameBody,
  [
    { label: L.modal.cancel, fn: () => {} },
    { label: L.modal.start, fn: reset }
  ]
);

$("rules").onclick = () => modal(
  L.modal.rulesTitle,
  L.modal.rulesBody(),
  [{ label: L.ui.close, fn: () => {} }]
);

$("tableMode").onchange = event => {
  document.body.classList.toggle("table-mode", event.target.checked);
  if (openingRollState) renderOpeningDiceDialog();
  else if (diceRollState) renderDiceDialog();
  whenAnimationsDone(() => renderAdvice());
  saveGame();
};

// Re-position the advice bubble whenever the board's layout changes.
// This catches tablet mode toggles, window resizes, and content changes
// (e.g. a status chip appearing on a unit card shifts the card's height).
if (typeof ResizeObserver !== "undefined") {
  const boardObserver = new ResizeObserver(() => {
    if (matchStarted) scheduleAdviceRender();
  });
  const hordeBoard = $("horde");
  const allianceBoard = $("alliance");
  if (hordeBoard) boardObserver.observe(hordeBoard);
  if (allianceBoard) boardObserver.observe(allianceBoard);
}

if (typeof MutationObserver !== "undefined") {
  const bodyObserver = new MutationObserver(() => {
    if (matchStarted) requestAnimationFrame(renderAdvice);
  });
  bodyObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
}

// Apply the language dictionary, then restore or initialize the match.
applyLanguage();

// Restore the last match on page load; create a new match on first launch.
if (!restoreGame()) {
  reset();
}

// Apply the language dictionary, then restore or initialize the match.
applyLanguage();

// Restore the last match on page load; create a new match on first launch.
if (!restoreGame()) {
  reset();
}

window.addEventListener("scroll", () => {
  if (matchStarted) scheduleAdviceRender();
});
window.addEventListener("resize", () => {
  if (matchStarted) scheduleAdviceRender();
});