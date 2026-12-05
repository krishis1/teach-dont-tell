(function () {
  const MODE_LABELS = {
    CLARIFY: 'Clarifying Question',
    HINT_1: 'Hint 1',
    HINT_2: 'Hint 2',
    REDIRECT: 'Redirect',
    REVEAL: 'Solution Revealed',
    SUMMARY: 'Summary'
  };

  let runToken = null;
  let currentState = null;
  let isBusy = false;

  const fallbackBanner = document.getElementById('fallback-banner');
  const turnCounter = document.getElementById('turn-counter');
  const hintCounter = document.getElementById('hint-counter');
  const statusBadge = document.getElementById('run-status-badge');
  const chatLog = document.getElementById('chat-log');
  const summaryCard = document.getElementById('summary-card');
  const summaryLabel = document.getElementById('summary-label');
  const summaryReason = document.getElementById('summary-reason');
  const summaryNextStep = document.getElementById('summary-next-step');
  const turnForm = document.getElementById('turn-form');
  const learnerInput = document.getElementById('learner-input');
  const submitBtn = document.getElementById('submit-btn');
  const showSolutionBtn = document.getElementById('show-solution-btn');
  const headerResetBtn = document.getElementById('header-reset-btn');
  const summaryResetBtn = document.getElementById('summary-reset-btn');
  const errorBanner = document.getElementById('error-banner');

  function showError(msg) {
    if (!msg) {
      errorBanner.hidden = true;
      errorBanner.textContent = '';
      return;
    }
    errorBanner.hidden = false;
    errorBanner.textContent = msg;
  }

  function renderIntroMessage() {
    chatLog.innerHTML = '';
    appendMessage({
      role: 'tutor',
      text: 'Walk me through how Binary Search finds 31 in the sorted array above. You have up to 3 turns and at most 2 hints.',
      modeLabel: 'Prompt'
    });
  }

  function appendMessage({ role, text, modeLabel }) {
    const article = document.createElement('article');
    article.className = `message ${role === 'learner' ? 'message-learner' : 'message-tutor'}`;

    const meta = document.createElement('div');
    meta.className = 'message-meta';

    const sender = document.createElement('span');
    sender.className = 'sender';
    sender.textContent = role === 'learner' ? 'You' : 'Tutor';
    meta.appendChild(sender);

    if (modeLabel) {
      const tag = document.createElement('span');
      tag.className = 'mode-tag';
      tag.textContent = modeLabel;
      meta.appendChild(tag);
    }

    const body = document.createElement('div');
    body.className = 'message-body';
    body.textContent = text;

    article.appendChild(meta);
    article.appendChild(body);
    chatLog.appendChild(article);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  function updateControls() {
    const ended = !currentState || currentState.status !== 'active';
    learnerInput.disabled = ended || isBusy;
    submitBtn.disabled = ended || isBusy;
    showSolutionBtn.disabled = ended || isBusy;

    if (!currentState) return;
    turnCounter.textContent = `${currentState.turnCount}/${currentState.maxTurns}`;
    hintCounter.textContent = `${currentState.hintCount}/${currentState.maxHints}`;

    statusBadge.className = 'status-badge';
    if (currentState.status === 'solved') {
      statusBadge.classList.add('status-solved');
      statusBadge.textContent = 'Completed';
    } else if (currentState.status === 'revealed') {
      statusBadge.classList.add('status-revealed');
      statusBadge.textContent = 'Solution Revealed';
    } else {
      statusBadge.classList.add('status-active');
      statusBadge.textContent = 'Active Run';
    }
  }

  function renderSummary(summary) {
    if (!summary) {
      summaryCard.hidden = true;
      return;
    }
    summaryCard.hidden = false;
    summaryCard.classList.toggle('summary-revealed', summary.label === 'Getting Started');
    summaryLabel.textContent = summary.label;
    summaryReason.textContent = summary.reason;
    summaryNextStep.textContent = summary.nextStep;
  }

  async function startNewRun() {
    isBusy = true;
    showError('');
    updateControls();

    try {
      const res = await fetch('/api/run/new', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not start a new run.');
      }

      runToken = data.token;
      currentState = data.state;
      fallbackBanner.hidden = true;
      renderSummary(null);
      renderIntroMessage();
      learnerInput.value = '';
    } catch (err) {
      showError(err.message);
    } finally {
      isBusy = false;
      updateControls();
      if (!learnerInput.disabled) {
        learnerInput.focus();
      }
    }
  }

  async function submitTurn({ message, action }) {
    if (!runToken || isBusy) return;
    if (!currentState || currentState.status !== 'active') return;

    isBusy = true;
    showError('');
    updateControls();

    const learnerDisplay =
      action === 'show_solution'
        ? '[Clicked Show Solution]'
        : (message || '').trim() || '(empty submission)';

    appendMessage({
      role: 'learner',
      text: learnerDisplay,
      modeLabel: `Turn ${currentState.turnCount + 1}`
    });

    try {
      const res = await fetch('/api/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: runToken,
          message,
          action
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to evaluate your response.');
      }

      runToken = data.token;
      currentState = data.state;
      fallbackBanner.hidden = !data.fallbackUsed;

      appendMessage({
        role: 'tutor',
        text: data.reply,
        modeLabel: MODE_LABELS[data.mode] || data.mode
      });

      if (data.summary) {
        renderSummary(data.summary);
      }

      if (action === 'submit') {
        learnerInput.value = '';
      }
    } catch (err) {
      showError(err.message);
    } finally {
      isBusy = false;
      updateControls();
      if (!learnerInput.disabled) {
        learnerInput.focus();
      }
    }
  }

  turnForm.addEventListener('submit', function (event) {
    event.preventDefault();
    submitTurn({ message: learnerInput.value, action: 'submit' });
  });

  learnerInput.addEventListener('keydown', function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!submitBtn.disabled) {
        submitTurn({ message: learnerInput.value, action: 'submit' });
      }
    }
  });

  showSolutionBtn.addEventListener('click', function () {
    submitTurn({ message: '', action: 'show_solution' });
  });

  headerResetBtn.addEventListener('click', startNewRun);
  summaryResetBtn.addEventListener('click', startNewRun);

  startNewRun();
})();
