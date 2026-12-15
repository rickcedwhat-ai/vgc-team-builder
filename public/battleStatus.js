// A result banner alone doesn't say how many Pokémon remained.
export function winScore(battle, ours, forfeit = false) {
  if (battle.result !== 'win' || forfeit || battle.blocked?.length || new Set(ours).size !== 4) return null;
  const down = new Set(battle.fainted);
  const foes = [...down].filter((tag) => tag.startsWith('them:'));
  const seen = new Set([...battle.leads, ...battle.seen]);
  if (foes.length !== 4 || !foes.every((tag) => seen.has(tag.slice(5)))) return null;
  if ([...down].some((tag) => tag.startsWith('you:') && !ours.includes(tag))) return null;
  const left = ours.filter((tag) => !down.has(tag)).length;
  return left ? `${left}-0` : null;
}

// A quiet feed is fine. After a gap, wait for a new field observation before recommending moves.
export function capturePause(camera, battle) {
  if (camera.blocked) return 'View blocked';
  if (!camera.live && (camera.interrupted || battle.cameraTeam)) return 'Capture disconnected';
  if (camera.interrupted) return 'Waiting for a fresh field reading';
  return '';
}

// Process successful notes in order, including a backlog delivered after the view cleared.
export function noteInterrupted(camera, battle, note) {
  if (battle.step !== 'play') return false;
  if (note.blocked) return true;
  if (camera.live && !camera.blocked && (note.refs?.length || note.text === 'next')) return false;
  return !!camera.interrupted;
}

export function startMatch(data, battle) {
  data.battle = battle;
  data.opponent = [];
  data.team.activePick = null;
}
