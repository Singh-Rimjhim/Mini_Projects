const cover = document.getElementById("cover");
const diary = document.getElementById("diary");
const openDiary = document.getElementById("openDiary");
const heading = document.getElementById("heading");
const entry = document.getElementById("entry");
const date = document.getElementById("date");
const pageNumber = document.getElementById("pageNumber");
const previous = document.getElementById("previous");
const next = document.getElementById("next");
const newPage = document.getElementById("newPage");
const savePage = document.getElementById("savePage");
const deletePage = document.getElementById("deletePage");
const page = document.getElementById("page");
/*DATA*/
let pages =
    JSON.parse(localStorage.getItem("diaryPages"))
    || [];
let currentPage = 0;
/*  OPEN DIARY */
openDiary.addEventListener("click", () => {
    cover.classList.add("open");
    setTimeout(() => {
        diary.classList.remove("hidden");
    }, 700);
});
/*CREATE FIRST PAGE*/
if (pages.length === 0) {
    pages.push({
        heading: "",
        entry: "",
        date: getDate()
    });
}
/*DATE*/
function getDate() {
    const now = new Date();
    return now.toLocaleDateString(
        "en-IN",
        {
            day: "numeric",
            month: "long",
            year: "numeric"
        }
    );
}
/*-------------DISPLAY PAGE---------------- */
function displayPage() {
    const current = pages[currentPage];
    heading.value = current.heading;
    entry.value = current.entry;
    date.textContent = current.date;
    pageNumber.textContent =
        `Page ${String(currentPage + 1).padStart(2, "0")}`;
}
/*--------------SAVE----------------*/
function saveCurrentPage() {
    pages[currentPage].heading =
        heading.value;
    pages[currentPage].entry =
        entry.value;
    localStorage.setItem(
        "diaryPages",
        JSON.stringify(pages)
    );
}
/*-------------SAVE BUTTON-------------*/
savePage.addEventListener("click", () => {
    saveCurrentPage();
    savePage.textContent = "✓ Saved";
    setTimeout(() => {
        savePage.textContent = "✓";
    }, 1200);
});
/*-------AUTO SAVE------------*/
heading.addEventListener(
    "input",
    saveCurrentPage
);
entry.addEventListener(
    "input",
    saveCurrentPage
);
/*----------NEXT PAGE---------------*/
next.addEventListener("click", () => {
    saveCurrentPage();
    if (currentPage >= pages.length - 1) {
        return;
    }
    page.classList.add("turn-next");
    setTimeout(() => {
        currentPage++;
        displayPage();
        page.classList.remove("turn-next");
    }, 400);
});
/*---------------PREVIOUS PAGE----------------*/
previous.addEventListener("click", () => {
    saveCurrentPage();
    if (currentPage <= 0) {
        return;
    }
    page.classList.add("turn-previous");
    setTimeout(() => {
        currentPage--;
        displayPage();
        page.classList.remove("turn-previous");
    }, 400);
});
/*------------------NEW PAGE-----------------*/
newPage.addEventListener("click", () => {
    saveCurrentPage();
    pages.push({
        heading: "",
        entry: "",
        date: getDate()
    });
    currentPage = pages.length - 1;
    displayPage();
    localStorage.setItem(
        "diaryPages",
        JSON.stringify(pages)
    );
});
/*--------DELETE PAGE----------------*/
deletePage.addEventListener("click", () => {
    if (!confirm(
        "Delete this diary page?"
    )) {
        return;
    }
    pages.splice(currentPage, 1);
    if (pages.length === 0) {
        pages.push({
            heading: "",
            entry: "",
            date: getDate()
        });
    }
    if (currentPage >= pages.length) {
        currentPage =pages.length - 1;
    }
    localStorage.setItem(
        "diaryPages",
        JSON.stringify(pages)
    );
    displayPage();
});
displayPage();
/* ============ SCRAPBOOK NAVIGATION ============ */

const scrapbookSection = document.getElementById("scrapbook");
const openScrapbookButton =document.getElementById("openScrapbook");
const backToDiaryButton = document.getElementById("backToDiary");

function openScrapbook() {
    diary.classList.add("hidden");
    scrapbookSection.classList.remove("hidden");
}

function closeScrapbook() {
    scrapbookSection.classList.add("hidden");
    diary.classList.remove("hidden");
}

if (backToDiaryButton) {
    backToDiaryButton.addEventListener("click", closeScrapbook);
}
if (openScrapbookButton) {
    openScrapbookButton.addEventListener("click",openScrapbook);
}
if (window.VintageDiary && window.VintageDiary.scrapbook) {
    window.VintageDiary.scrapbook.init();
}