document.addEventListener("DOMContentLoaded", () => {
  // Infobox ANIME / Manga tabs
  const buttons = document.querySelectorAll(".tab-btn");
  const images = document.querySelectorAll(".char-img");

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      buttons.forEach((b) => b.classList.remove("active"));
      images.forEach((img) => img.classList.remove("active"));

      btn.classList.add("active");
      const targetId = btn.getAttribute("data-target");
      document.getElementById(targetId)?.classList.add("active");
    });
  });

  // Inline Contents [hide]/[show] toggle
  const contentNav = document.getElementById("toc-nav");
  const tocToggle = contentNav?.querySelector(".toc-toggle");
  const tocLabel = contentNav?.querySelector(".toc-toggle-label");

  tocToggle?.addEventListener("click", () => {
    const collapsed = contentNav.classList.toggle("is-collapsed");
    tocToggle.setAttribute("aria-expanded", String(!collapsed));
    tocLabel.textContent = collapsed ? "show" : "hide";
  });

  // Floating Contents window
  const floatBtn = contentNav?.querySelector(".toc-float-btn");
  const floatPanel = document.getElementById("toc-float");
  const floatBody = floatPanel?.querySelector(".toc-float-body");
  const dragHandle = document.getElementById("toc-drag-handle");
  const dockBtn = floatPanel?.querySelector(".toc-dock");
  const copyFloatBtn = floatPanel?.querySelector(".toc-copy-float");
  const collapseBtn = floatPanel?.querySelector(".toc-collapse");
  const closeBtn = floatPanel?.querySelector(".toc-close");

  floatBtn?.addEventListener("click", () => {
    const sourceList = contentNav?.querySelector(".toc-list");
    if (!sourceList || !floatBody || !floatPanel) return;
    floatBody.innerHTML = "";
    floatBody.appendChild(sourceList.cloneNode(true));
    floatPanel.hidden = false;
  });

  closeBtn?.addEventListener("click", () => {
    floatPanel.hidden = true;
  });

  dockBtn?.addEventListener("click", () => {
    floatPanel.hidden = true;
    contentNav?.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  collapseBtn?.addEventListener("click", () => {
    floatPanel?.classList.toggle("is-collapsed");
  });

  copyFloatBtn?.addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}#toc-nav`;
    try {
      await navigator.clipboard.writeText(url);
      copyFloatBtn.title = "Copied!";
    } catch {
      copyFloatBtn.title = "Copy failed";
    }
  });

  let isDragging = false;
  let offsetX = 0;
  let offsetY = 0;

  dragHandle?.addEventListener("mousedown", (e) => {
    if (e.target.closest("button") || !floatPanel) return;
    isDragging = true;
    const rect = floatPanel.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    floatPanel.style.right = "auto";
  });

  document.addEventListener("mousemove", (e) => {
    if (!isDragging || !floatPanel) return;
    const maxX = window.innerWidth - floatPanel.offsetWidth;
    const maxY = window.innerHeight - floatPanel.offsetHeight;
    floatPanel.style.left = `${Math.max(0, Math.min(maxX, e.clientX - offsetX))}px`;
    floatPanel.style.top = `${Math.max(0, Math.min(maxY, e.clientY - offsetY))}px`;
  });

  document.addEventListener("mouseup", () => {
    isDragging = false;
  });
  // Comments composer, toolbar & replies
  const commentTrigger = document.getElementById("comment-trigger");
  const commentForm = document.getElementById("new-comment-form");
  const commentInput = document.getElementById("new-comment-input");
  const commentNameInput = document.getElementById("comment-name-input");
  const commentCancel = document.getElementById("comment-cancel");
  const commentsList = document.getElementById("comments-list");
  const commentsCount = document.getElementById("comments-count");
  const commentStatus = document.getElementById("comment-status");

  const formatToggle = document.getElementById("format-toggle");
  const formatMenu = document.getElementById("format-menu");
  const insertLinkBtn = document.getElementById("insert-link-btn");
  const insertImageBtn = document.getElementById("insert-image-btn");
  const imageFileInput = document.getElementById("image-file-input");
  const composerAttachments = document.getElementById("composer-attachments");

  const commentsStorageKey = "kaoruko-wiki-comments-v1";
  const authorStorageKey = "kaoruko-wiki-comment-author-v1";
  const ownerStorageKey = "kaoruko-wiki-comment-owner-v1";
  const maxImageSize = 1024 * 1024;
  const maxImagesPerComment = 2;
  let pendingImages = [];
  let commentOwnerId = "";
  let comments = [];

  function showCommentStatus(message, isError = false) {
    if (!commentStatus) return;
    commentStatus.textContent = message;
    commentStatus.hidden = !message;
    commentStatus.classList.toggle("is-error", isError);
  }

  function getNewId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function loadComments() {
    try {
      const saved = localStorage.getItem(commentsStorageKey);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) {
        throw new Error("Saved comments are not in the expected format.");
      }
      return parsed;
    } catch (error) {
      showCommentStatus(
        `Could not load saved comments: ${error.message}`,
        true,
      );
      return [];
    }
  }

  function saveComments(nextComments) {
    try {
      localStorage.setItem(commentsStorageKey, JSON.stringify(nextComments));
      return true;
    } catch (error) {
      showCommentStatus(
        `Could not save this change in this browser: ${error.message}`,
        true,
      );
      return false;
    }
  }

  function getCommentAuthor() {
    return commentNameInput?.value.trim() || "Guest";
  }

  function isCurrentAuthor(comment) {
    return (
      comment.ownerId === commentOwnerId &&
      comment.author === getCommentAuthor()
    );
  }

  function formatCommentDate(dateValue) {
    const date = new Date(dateValue);
    return Number.isNaN(date.getTime()) ? "Unknown date" : date.toLocaleDateString();
  }

  function createAvatar(small = false) {
    const avatar = document.createElement("span");
    avatar.className = small ? "comment-avatar small" : "comment-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.innerHTML = `
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none"
        stroke="currentColor" stroke-width="1.8">
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 19c0-3.5 3.1-6 7-6s7 2.5 7 6" />
      </svg>`;
    return avatar;
  }

  function renderPendingImages() {
    if (!composerAttachments) return;
    composerAttachments.innerHTML = "";
    pendingImages.forEach((src, index) => {
      const chip = document.createElement("div");
      chip.className = "attachment-chip";

      const img = document.createElement("img");
      img.src = src;
      img.alt = "Attached image preview";

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "attachment-remove";
      removeBtn.textContent = "×";
      removeBtn.setAttribute("aria-label", "Remove image");
      removeBtn.addEventListener("click", () => {
        pendingImages.splice(index, 1);
        renderPendingImages();
      });

      chip.append(img, removeBtn);
      composerAttachments.appendChild(chip);
    });
  }

  function createCommentMenu(comment) {
    const wrap = document.createElement("div");
    wrap.className = "comment-menu-wrap";

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "comment-menu";
    trigger.setAttribute("aria-label", "Comment options");
    trigger.setAttribute("aria-expanded", "false");
    trigger.textContent = "⋮";

    const menu = document.createElement("div");
    menu.className = "comment-menu-panel";
    menu.hidden = true;

    const followButton = document.createElement("button");
    followButton.type = "button";
    followButton.dataset.commentAction = "follow";
    followButton.textContent = comment.followed
      ? "Unfollow comment"
      : "Follow comment";
    menu.appendChild(followButton);

    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.dataset.commentAction = "copy";
    copyButton.textContent = "Copy link";
    menu.appendChild(copyButton);

    if (isCurrentAuthor(comment)) {
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.dataset.commentAction = "delete";
      deleteButton.className = "comment-menu-delete";
      deleteButton.textContent = "Delete comment";
      menu.appendChild(deleteButton);
    }

    wrap.append(trigger, menu);
    return wrap;
  }

  function createReplyElement(reply, commentId) {
    const item = document.createElement("div");
    item.className = "reply-item";

    const heading = document.createElement("div");
    heading.className = "reply-header";
    const author = document.createElement("span");
    author.className = "comment-author";
    author.textContent = reply.author || "Guest";
    const dot = document.createElement("span");
    dot.className = "comment-dot";
    dot.textContent = "•";
    const date = document.createElement("time");
    date.className = "comment-date";
    date.dateTime = reply.createdAt || "";
    date.textContent = formatCommentDate(reply.createdAt);
    heading.append(author, dot, date);

    const body = document.createElement("div");
    body.className = "reply-body";
    body.textContent = reply.text || "";
    item.append(heading, body);

    if (reply.ownerId === commentOwnerId && reply.author === getCommentAuthor()) {
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "reply-delete";
      removeButton.dataset.replyId = reply.id;
      removeButton.dataset.commentId = commentId;
      removeButton.textContent = "Delete";
      item.appendChild(removeButton);
    }
    return item;
  }

  function renderComments() {
    if (!commentsList) return;
    commentsList.replaceChildren();

    comments.forEach((comment) => {
      const card = document.createElement("article");
      card.className = "comment-card";
      card.id = `comment-${comment.id}`;

      const header = document.createElement("div");
      header.className = "comment-header";
      const user = document.createElement("div");
      user.className = "comment-user";
      user.appendChild(createAvatar(true));

      const author = document.createElement("span");
      author.className = "comment-author";
      author.textContent = comment.author || "Guest";
      const dot = document.createElement("span");
      dot.className = "comment-dot";
      dot.textContent = "•";
      const date = document.createElement("time");
      date.className = "comment-date";
      date.dateTime = comment.createdAt || "";
      date.textContent = formatCommentDate(comment.createdAt);
      user.append(author, dot, date);
      header.append(user, createCommentMenu(comment));

      const body = document.createElement("p");
      body.className = "comment-body";
      body.innerHTML = comment.text ? renderCommentHtml(comment.text) : "";

      const cardContent = [header, body];
      if (Array.isArray(comment.images) && comment.images.length) {
        const imageList = document.createElement("div");
        imageList.className = "comment-images";
        comment.images.forEach((src) => {
          if (
            typeof src !== "string" ||
            !/^data:image\/(?:gif|png|jpe?g|webp);base64,/i.test(src)
          ) {
            return;
          }
          const image = document.createElement("img");
          image.src = src;
          image.alt = `Image attached by ${comment.author || "Guest"}`;
          image.loading = "lazy";
          imageList.appendChild(image);
        });
        if (imageList.childElementCount) cardContent.push(imageList);
      }

      const replies = document.createElement("div");
      replies.className = "replies-list";
      (Array.isArray(comment.replies) ? comment.replies : []).forEach((reply) => {
        replies.appendChild(createReplyElement(reply, comment.id));
      });

      const replyForm = document.createElement("form");
      replyForm.className = "reply-input-bar";
      replyForm.dataset.commentId = comment.id;
      const replyInput = document.createElement("input");
      replyInput.type = "text";
      replyInput.className = "reply-input";
      replyInput.placeholder = "Write a reply";
      replyInput.setAttribute("aria-label", "Write a reply");
      replyInput.autocomplete = "off";
      const replyButton = document.createElement("button");
      replyButton.type = "submit";
      replyButton.className = "comment-submit";
      replyButton.textContent = "Reply";
      replyForm.append(replyInput, replyButton);

      card.append(...cardContent, replies, replyForm);
      commentsList.appendChild(card);
    });

    updateCommentCount();
  }

  function openComposer() {
    if (!commentTrigger || !commentForm) return;
    commentTrigger.hidden = true;
    commentTrigger.style.display = "none";
    commentForm.hidden = false;
    commentForm.style.display = "block";
    commentInput?.focus();
  }

  function closeComposer() {
    if (!commentTrigger || !commentForm) return;
    commentForm.hidden = true;
    commentForm.style.display = "none";
    commentTrigger.hidden = false;
    commentTrigger.style.display = "flex";
    if (commentInput) commentInput.value = "";
    if (formatMenu) formatMenu.hidden = true;
    formatToggle?.setAttribute("aria-expanded", "false");
    pendingImages = [];
    renderPendingImages();
  }

  function wrapSelection(before, after, fallback) {
    if (!commentInput) return;
    const start = commentInput.selectionStart;
    const end = commentInput.selectionEnd;
    const selected = commentInput.value.slice(start, end) || fallback;
    commentInput.setRangeText(
      `${before}${selected}${after}`,
      start,
      end,
      "select",
    );
    commentInput.focus();
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isSafeUrl(url, allowAssetPath = false) {
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) return true;
    if (allowAssetPath && /^assets\/[\w./-]+$/i.test(trimmed)) return true;
    return false;
  }

  function renderCommentHtml(raw) {
    let html = escapeHtml(raw);
    html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, url) =>
      isSafeUrl(url, true) ? `<img src="${url.trim()}" alt="${alt}">` : "",
    );
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) =>
      isSafeUrl(url, false)
        ? `<a href="${url.trim()}" target="_blank" rel="noopener noreferrer">${label}</a>`
        : label,
    );
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    html = html.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
    return html.replace(/\n/g, "<br>");
  }

  function updateCommentCount() {
    if (!commentsCount) return;
    const total = comments.length;
    commentsCount.textContent = `${total} ${total === 1 ? "Comment" : "Comments"}`;
  }

  try {
    commentOwnerId = localStorage.getItem(ownerStorageKey) || getNewId();
    localStorage.setItem(ownerStorageKey, commentOwnerId);
    if (commentNameInput) {
      commentNameInput.value = localStorage.getItem(authorStorageKey) || "";
    }
  } catch (error) {
    showCommentStatus(
      `Browser storage is unavailable, so comments cannot be saved: ${error.message}`,
      true,
    );
  }

  comments = loadComments();
  renderComments();

  commentNameInput?.addEventListener("input", () => {
    try {
      localStorage.setItem(authorStorageKey, commentNameInput.value.trim());
      renderComments();
    } catch (error) {
      showCommentStatus(`Could not save your name: ${error.message}`, true);
    }
  });

  commentTrigger?.addEventListener("click", openComposer);
  commentCancel?.addEventListener("click", closeComposer);

  formatToggle?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!formatMenu) return;
    const isOpen = !formatMenu.hidden;
    formatMenu.hidden = isOpen;
    formatToggle.setAttribute("aria-expanded", String(!isOpen));
  });

  formatMenu?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-format]");
    if (!btn) return;
    const map = {
      bold: ["**", "**", "bold text"],
      italic: ["*", "*", "italic text"],
      strike: ["~~", "~~", "strikethrough"],
      code: ["`", "`", "code"],
    };
    const [before, after, fallback] = map[btn.dataset.format] || ["", "", ""];
    wrapSelection(before, after, fallback);
    formatMenu.hidden = true;
    formatToggle?.setAttribute("aria-expanded", "false");
  });

  document.addEventListener("click", (e) => {
    if (!formatMenu || formatMenu.hidden) return;
    if (!e.target.closest(".format-dropdown")) {
      formatMenu.hidden = true;
      formatToggle?.setAttribute("aria-expanded", "false");
    }
  });

  insertLinkBtn?.addEventListener("click", () => {
    if (!commentInput) return;
    const url = prompt("Enter URL (https://...)");
    if (!url) return;
    const safeUrl = /^https?:\/\//i.test(url.trim())
      ? url.trim()
      : `https://${url.trim()}`;
    const start = commentInput.selectionStart;
    const end = commentInput.selectionEnd;
    const label = commentInput.value.slice(start, end) || "link text";
    commentInput.setRangeText(`[${label}](${safeUrl})`, start, end, "end");
    commentInput.focus();
  });

  insertImageBtn?.addEventListener("click", () => {
    imageFileInput?.click();
  });

  imageFileInput?.addEventListener("change", () => {
    const files = Array.from(imageFileInput.files || []);
    if (!files.length) return;
    if (pendingImages.length + files.length > maxImagesPerComment) {
      showCommentStatus(
        `You can attach up to ${maxImagesPerComment} images or GIFs per comment.`,
        true,
      );
      imageFileInput.value = "";
      return;
    }
    const invalidFile = files.find(
      (file) => !/^image\/(?:gif|png|jpe?g|webp)$/i.test(file.type),
    );
    if (invalidFile) {
      showCommentStatus("Choose a PNG, JPG, WEBP, or GIF image.", true);
      imageFileInput.value = "";
      return;
    }
    const oversizedFile = files.find((file) => file.size > maxImageSize);
    if (oversizedFile) {
      showCommentStatus(
        "Each image or GIF must be 1 MB or smaller for browser storage.",
        true,
      );
      imageFileInput.value = "";
      return;
    }

    Promise.all(
      files.map(
        (file) =>
          new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () =>
              reject(new Error(`Could not read ${file.name}.`));
            reader.readAsDataURL(file);
          }),
      ),
    )
      .then((images) => {
        pendingImages.push(...images.filter((image) => typeof image === "string"));
        renderPendingImages();
        showCommentStatus("");
      })
      .catch((error) => showCommentStatus(error.message, true))
      .finally(() => {
        imageFileInput.value = "";
      });
  });

  commentForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = commentInput?.value.trim() || "";
    if ((!text && pendingImages.length === 0) || !commentsList) return;

    const comment = {
      id: getNewId(),
      ownerId: commentOwnerId,
      author: getCommentAuthor(),
      text,
      images: [...pendingImages],
      createdAt: new Date().toISOString(),
      followed: false,
      replies: [],
    };
    const nextComments = [comment, ...comments];
    if (!saveComments(nextComments)) return;
    comments = nextComments;
    renderComments();
    showCommentStatus("");
    closeComposer();
  });

  commentsList?.addEventListener("submit", (e) => {
    const replyForm = e.target.closest(".reply-input-bar");
    if (!replyForm) return;
    e.preventDefault();

    const input = replyForm.querySelector(".reply-input");
    const text = input?.value.trim();
    if (!text) return;
    const commentId = replyForm.dataset.commentId;
    const reply = {
      id: getNewId(),
      ownerId: commentOwnerId,
      author: getCommentAuthor(),
      text,
      createdAt: new Date().toISOString(),
    };
    const nextComments = comments.map((comment) =>
      comment.id === commentId
        ? { ...comment, replies: [...(comment.replies || []), reply] }
        : comment,
    );
    if (!saveComments(nextComments)) return;
    comments = nextComments;
    renderComments();
    showCommentStatus("");
  });

  commentsList?.addEventListener("click", (e) => {
    const menuTrigger = e.target.closest(".comment-menu");
    if (menuTrigger) {
      const menu = menuTrigger.nextElementSibling;
      const isOpen = !menu.hidden;
      commentsList.querySelectorAll(".comment-menu-panel").forEach((panel) => {
        panel.hidden = true;
        panel.previousElementSibling.setAttribute("aria-expanded", "false");
      });
      menu.hidden = isOpen;
      menuTrigger.setAttribute("aria-expanded", String(!isOpen));
      return;
    }

    const actionButton = e.target.closest("[data-comment-action]");
    if (actionButton) {
      const card = actionButton.closest(".comment-card");
      const commentId = card?.id.replace(/^comment-/, "");
      const comment = comments.find((entry) => entry.id === commentId);
      if (!comment) return;

      if (actionButton.dataset.commentAction === "delete") {
        if (
          !isCurrentAuthor(comment) ||
          !confirm("Delete your comment?")
        ) {
          return;
        }
        const nextComments = comments.filter((entry) => entry.id !== commentId);
        if (saveComments(nextComments)) {
          comments = nextComments;
          renderComments();
          showCommentStatus("");
        }
        return;
      }

      if (actionButton.dataset.commentAction === "follow") {
        const nextComments = comments.map((entry) =>
          entry.id === commentId ? { ...entry, followed: !entry.followed } : entry,
        );
        if (saveComments(nextComments)) {
          comments = nextComments;
          renderComments();
        }
        return;
      }

      if (actionButton.dataset.commentAction === "copy") {
        const url = `${location.href.split("#")[0]}#comment-${commentId}`;
        if (typeof navigator.clipboard?.writeText !== "function") {
          showCommentStatus(`Copy this comment link: ${url}`);
          return;
        }
        navigator.clipboard
          .writeText(url)
          .then(() => showCommentStatus("Comment link copied."))
          .catch(() => showCommentStatus(`Copy this comment link: ${url}`));
        return;
      }
    }

    const replyDeleteButton = e.target.closest(".reply-delete");
    if (replyDeleteButton) {
      const { commentId, replyId } = replyDeleteButton.dataset;
      const comment = comments.find((entry) => entry.id === commentId);
      const reply = comment?.replies?.find((entry) => entry.id === replyId);
      if (
        !comment ||
        !reply ||
        reply.ownerId !== commentOwnerId ||
        reply.author !== getCommentAuthor() ||
        !confirm("Delete your reply?")
      ) {
        return;
      }
      const nextComments = comments.map((entry) =>
        entry.id === commentId
          ? { ...entry, replies: entry.replies.filter((item) => item.id !== replyId) }
          : entry,
      );
      if (saveComments(nextComments)) {
        comments = nextComments;
        renderComments();
      }
    }
  });

  document.addEventListener("click", (e) => {
    if (e.target.closest(".comment-menu-wrap")) return;
    commentsList?.querySelectorAll(".comment-menu-panel").forEach((panel) => {
      panel.hidden = true;
      panel.previousElementSibling.setAttribute("aria-expanded", "false");
    });
  });

  window.addEventListener("storage", (e) => {
    if (e.key !== commentsStorageKey) return;
    comments = loadComments();
    renderComments();
  });
});
