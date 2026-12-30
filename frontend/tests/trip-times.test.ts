import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasErrors,
  readTimes,
  timeOf,
  timesFrom,
  usualPattern
} from '../src/lib/features/admin/trip-times';

/** "10:00" is both arrival and departure, "10:05-10:07" is a wait. */
const rows = (...times: string[]) =>
  times.map((time) => {
    const [arrival, departure = arrival] = time.split('-');
    return { arrival, departure };
  });
const errorsOf = (...times: string[]) => readTimes(rows(...times)).errors;

test('a time is read the way people type it', () => {
  for (const text of ['7:30', '07:30', '7.30', '730', '0730', ' 7 30 '])
    assert.equal(timeOf(text), '07:30', text);
  for (const text of ['', '7', '24:00', '12:60', '7:3', 'půl', '1:2:3', '12345'])
    assert.equal(timeOf(text), null, text);
  assert.equal(timeOf('0:04'), '00:04');
});

test('a new trip repeats the travel times of another one', () => {
  const { minutes } = readTimes(rows('07:00', '07:04-07:06', '07:15'));
  assert.deepEqual(timesFrom(minutes, 7 * 60 + 30), rows('07:30', '07:34-07:36', '07:45'));
  // Past midnight the clock starts again.
  assert.deepEqual(timesFrom(minutes, 23 * 60 + 55), rows('23:55', '23:59-00:01', '00:10'));
  assert.deepEqual(timesFrom(usualPattern(3), 600), rows('10:00', '10:03', '10:06'));
});

test('times after midnight belong to the next day', () => {
  const { minutes, errors } = readTimes(rows('23:52', '23:58-00:01', '00:04'));
  assert.equal(hasErrors(errors), false);
  assert.deepEqual(minutes, [
    { arrival: 1432, departure: 1432 },
    { arrival: 1438, departure: 1441 },
    { arrival: 1444, departure: 1444 }
  ]);
});

test('times that go back are mistakes, equal times are not', () => {
  assert.equal(hasErrors(errorsOf('10:00', '10:00', '10:05-10:05')), false);
  assert.deepEqual(errorsOf('10:00', '10:06-10:04', '10:10'), [
    {},
    { departure: 'Odjezd je dřív než příjezd.' },
    {}
  ]);
  assert.deepEqual(errorsOf('10:00', '10:05-10:06', '10:04'), [
    {},
    {},
    { arrival: 'Příjezd je dřív než odjezd z předchozí zastávky.' }
  ]);
  // One mistake is reported once, neither its other time nor the next stops complain.
  const named = (...times: string[]) =>
    errorsOf(...times).flatMap((row, index) => Object.keys(row).map((side) => `${index} ${side}`));
  assert.deepEqual(named('10:00', '09:05-10:06', '10:10'), ['1 arrival']);
  assert.deepEqual(named('10:00', '09:05', '10:10'), ['1 arrival']);
  assert.deepEqual(named('10:00', '13:05', '13:10'), ['1 arrival']);
  assert.deepEqual(named('10:00', '10:05-09:06', '10:10'), ['1 departure']);
});

test('hours on the way are typos', () => {
  assert.equal(hasErrors(errorsOf('10:00', '12:00-13:00', '15:00')), false);
  assert.deepEqual(errorsOf('10:00', '12:01', '12:05')[1], {
    arrival: 'Cesta sem trvá víc než 2 hodiny.'
  });
  assert.deepEqual(errorsOf('10:00', '10:05-11:06', '11:10')[1], {
    departure: 'Autobus tu stojí přes hodinu.'
  });
  const long = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'];
  assert.equal(hasErrors(errorsOf(...long)), false);
  assert.deepEqual(errorsOf(...long, '20:01').at(-1), {
    arrival: 'Celá jízda může trvat nejvýš 12 hodin.'
  });
});

test('missing and unreadable times are named', () => {
  assert.deepEqual(errorsOf('10:00', '-10:05', '25:00-10:10'), [
    {},
    { arrival: 'Vyplňte čas.' },
    { arrival: 'Zadejte čas, například 07:30.' }
  ]);
  // Nothing at all: the first departure is enough to begin with.
  assert.deepEqual(errorsOf('', '', ''), [{ departure: 'Vyplňte první odjezd.' }, {}, {}]);
  // The first stop is left on the day the trip belongs to.
  assert.deepEqual(errorsOf('23:55-00:05', '00:10')[0], {
    departure: 'Z první zastávky musí autobus odjet ještě před půlnocí.'
  });
});
