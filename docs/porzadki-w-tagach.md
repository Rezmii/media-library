# Porządki w tagach

Instrukcja dla Claude'a na prośbę typu „wyczyść tagi”. Pierwsze duże porządki: 31.12.2026 (2868 → 2466 tagów).
Raport i zapis robi gotowy skrypt, więc nie trzeba od nowa rozpoznawać kodu ani bazy.

## Stan docelowy

- Każdy tag ma w bazie kategorię `Tag.category`: `GENRE` (gatunek), `CREATOR` (twórca), `PLATFORM`, `YEAR`,
  `OTHER` (tylko tagi dopisane ręcznie, które nie pasują nigdzie indziej).
- Gatunki po polsku i wspólne dla wszystkich typów, wielką literą („Akcja”, „Strzelanka”, „Rap”). Szczegółowe
  gatunki muzyki ze Spotify zostają po angielsku małą literą („cloud rap”).
- Film i serial: gatunki, rok, reżyser (tylko film) i do 5 aktorów. Gra: gatunki, platformy, rok.
- Książka: 1–3 gatunki, rok, autor bez tłumaczy. Album: gatunek główny, rok, osobny tag dla każdego wykonawcy.
- Nie ma tagów technicznych („movie”, „tv”), haseł z katalogów książek ani tagów bez pozycji.
- Zasady dla nowych pozycji są w `core/tags.ts`, a dobór w `collectAutoTags` (`actions/media-actions.ts`).

## Jak to zrobić

`.env` prowadzi do produkcyjnej bazy, także z localhosta.

1. **Raport** (sam odczyt, ok. 15 s):
   `node scripts/tags.mjs raport C:/Users/Bartek/prywatne/kod/media-library-kopie/RRRR-MM-DD-tagi`
   W folderze powstaną `raport.md` (lista problemów), `kopia.json` (stan do cofnięcia) i `plan-szablon.json`.
2. **Plan:** zapisz `plan.json` w tym samym folderze, na wzór szablonu. W `items` zostaw tylko zmieniane pozycje:
   `old` bez zmian, w `new` docelowe tagi. W `cats` wpisz kategorię każdego nowego tagu i każdego, któremu ją
   zmieniasz, np. `{"Strzelanka": "GENRE"}`. Nowy tag bez wpisu dostanie `OTHER`.
3. **Zgoda Bartka:** pokaż listę „było, będzie” i to, czego nie jesteś pewien. Bez zgody nie zapisuj.
4. **Próba:** `node scripts/tags.mjs zapis <folder>` wykonuje wszystko i wycofuje.
5. **Zapis:** to samo z `--na-serio`. Skrypt odmówi, gdy tagi zmieniły się po raporcie; wtedy zacznij od kroku 1.
6. **Kontrola:** nowy raport do innego folderu. Potem trzeba odświeżyć stronę: podstrony są statyczne i pokażą nowe
   tagi po dowolnej zmianie w aplikacji albo po wdrożeniu.
7. Gdy ten sam bałagan wraca przy nowych pozycjach, popraw też `core/tags.ts`, nie tylko dane.

Cofnięcie: `node scripts/tags.mjs cofnij <folder>`, a po udanej próbie to samo z `--na-serio`. Porządki z 31.12.2026
cofa skrypt z ich folderu: `node run.cjs <folder projektu> cofnij`, tak samo z próbą i `--na-serio`.

## Na co patrzeć w raporcie

- **Kategoria OTHER:** tagi dopisane ręcznie. Gatunkom i twórcom nadaj kategorię, resztę zostaw.
- **Gatunki użyte raz:** literówki i angielskie nazwy spoza słownika. 31.12.2026 zostało 37, głównie odmiany rocka,
  jazzu i hip-hopu ze Spotify; są poprawne.
- **Osoby spoza obsady według TMDB:** zwykle błąd, ale TMDB czasem zmienia zapis nazwiska. Prawdziwego twórcę dopisz
  do `KNOWN_ALIASES` w skrypcie, zawsze przy konkretnym tytule.
- **Pozycje bez gatunku:** głównie książki i albumy nowych wykonawców, bo Open Library i Spotify często nie podają
  gatunku. Dobierz go ręcznie, a gdy nie masz pewności, zapytaj Bartka.
- **Sklejeni twórcy:** „Tyler, The Creator” to jeden wykonawca.

Czego raport nie wykryje: błędnego gatunku, który brzmi wiarygodnie, i wyboru między „Sci-Fi” a „Fantasy”
w serialach (gdy nie da się rozstrzygnąć, automat daje oba). To trzeba przejrzeć samemu.

## Niezałatwione

- 19 albumów miało 31.12.2026 w `metadata.releaseDate` inny rok niż Spotify (tag z rokiem był dobry). Poprawki nie
  zrobiono, bo Bartek jeszcze o niej nie zdecydował.
