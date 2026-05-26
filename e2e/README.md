# KidOS E2E

Systemowe testy Playwright dla pełnego przepływu KidOS: realny backend, realny frontend i prawdziwa przeglądarka.

## Uruchomienie

```bash
make e2e
```

Domyślnie testy używają osobnego projektu Docker Compose `kidos_e2e`,
bazy `kidback_e2e`, Postgresa na `15432`, Redisa na `16379`, MinIO na
`19000`, backendu na `127.0.0.1:18000` i frontendu na `127.0.0.1:13000`.
Po `make e2e` kontenery E2E są zamykane przez `make e2e-down`.

## Zakres obecnych scenariuszy

- organizator tworzy ofertę przez `/offers/new` i zapisuje grupę w builderze,
- organizator dodaje lokalizację, udogodnienia, salę, wyposażenie i prowadzącego z modali buildera,
- builder blokuje zapis po usunięciu wymaganej sali, a po poprawce pozwala zapisać grupę,
- organizator publikuje ofertę z listy `/offers`, a rodzic rezerwuje właśnie tę ofertę,
- organizator ma lokalizację, salę, instruktora, ofertę, grupę, cenę i terminy,
- rodzic loguje się, wybiera dziecko, wybiera płatność miesięczną i opłaca zapis,
- rodzic może wybrać płatność za cały semestr zamiast miesięcznej,
- rodzic może wybrać raty, opłacić kolejną ratę i widzi następną w `/my-account/bookings`,
- rodzic może dopisać drugie dziecko po pierwszym zapisie,
- organizator widzi zmianę w `/customers`, `/calendar`, `/finances`, `/analytics`,
- anulowany checkout zwalnia miejsce i nie tworzy zapisu ani wpłaty,
- porzucony checkout wygaszony webhookiem zwalnia miejsce bez tworzenia zapisu,
- dziecko poza zakresem wieku blokuje UI i backend,
- brak miejsc przełącza ofertę na listę oczekujących i stan utrzymuje się po odświeżeniu,
- archiwizacja oferty usuwa ją z marketplace i zostawia historię w panelu organizatora,
- równoległe próby zajęcia ostatniego miejsca mogą utworzyć tylko jeden aktywny seat hold,
- podwójne potwierdzenie checkouta nie dubluje zapisu ani wpłaty,
- anulowanie aktywnego zapisu oferuje zwolnione miejsce kolejnej rodzinie z waitlisty,
- rodzina z waitlisty po opłaceniu miejsca znika z aktywnej listy oczekujących,
- macierz formatów `one_time_event`, `multi_day_event`, `appointment_slots`, `recurring_class` tworzy poprawne rezerwacje albo zapisy,
- `capacity_counts=all_attendees` i `pricing_unit=per_booking` liczą uczestników i kwotę niezależnie od liczby dzieci,
- role `reception`, `instructor`, `location_manager` mają sprawdzane dostępne i zabronione endpointy,
- marketplace filtruje po polskich znakach, wieku, dacie, godzinie, mieście, radiusie i sortowaniu,
- sesja bez “zapamiętaj mnie” zostaje ciasteczkiem sesyjnym, a po usunięciu cookies chronione route wracają do logowania,
- test `@responsive` sprawdza brak poziomego overflow na marketplace oraz głównych panelach organizatora.

Desktop uruchamia pełny zestaw testów. Tablet i mobile uruchamiają tylko testy
oznaczone `@responsive`, żeby CI nie powielało wszystkich scenariuszy na każdym
viewporcie.

## Płatności

E2E używa `E2E_ENABLED=true`. Backend nie wywołuje wtedy Stripe, tylko zwraca lokalny fake checkout `/e2e-checkout`. Strona fake checkouta woła chronione endpointy `/api/v1/e2e/...` z `E2E_SECRET` i uruchamia tę samą domenową logikę, którą normalnie odpala webhook Stripe.

Ten tryb nie jest włączany w produkcji.
