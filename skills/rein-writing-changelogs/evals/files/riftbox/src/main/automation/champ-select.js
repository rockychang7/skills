let queueing = false;

// Stop auto-matchmaking when the champion select was dodged, so a dodge does not requeue by itself.
function onChampSelectEnded({ dodged }) {
  if (dodged) queueing = false;
}

function watchChampSelect() {
  queueing = true;
}

module.exports = { watchChampSelect, onChampSelectEnded, isQueueing: () => queueing };
