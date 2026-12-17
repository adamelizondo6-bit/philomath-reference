/* Philomath Reference — formula map data.
   Every formula on the formula sheet is placed once, in the area it belongs to. The name, the
   formula text and the lesson it opens are read from the sheet itself (by slug), so this file only
   says where a formula sits and what it connects to.

   regions: id, title, short (label on the zoomed-out map; \u00AD marks where a long word may break),
            hue (0-359; no two areas share one, and areas that end up touching are kept far apart
            in colour), blurb, groups.
   group:   t = heading, n = how the formulas in the group fit together, f = formula slugs,
            see = [[slug, why], ...] formulas elsewhere on the map that connect to this group.
   order:   one chain through all the areas in which neighbours are related. The map lays the chain
            out in columns that snake down and up, as many as suit the screen, so neighbours in the
            chain always end up next to each other.
   tools/check.js verifies that every sheet formula appears exactly once and every link resolves. */
window.FMAP = {
  order: ['lists', 'seq', 'remain', 'divis', 'primes', 'arith', 'expo', 'roots', 'quad', 'ineq', 'func', 'plane', 'lines',
    'work', 'chase', 'rates', 'units', 'money', 'pct', 'frac', 'sets', 'prob', 'choose', 'rules', 'fact'],
  regions: [
    {
      id: 'lists', title: 'Evenly spaced lists and averages', short: 'Evenly spaced lists', hue: 97,
      blurb: 'How many numbers are in a list, what the middle is, and what they add up to. With even spacing all three come from the two ends.',
      groups: [
        { t: 'How many numbers', n: 'Subtract the ends, divide by the spacing, then add 1.',
          f: ['count-terms-in-a-list', 'line-up-totals'],
          see: [['numbers-with-a-given-remainder', 'numbers with one remainder are evenly spaced'], ['leading-digit-is-never-0', 'counting numbers by their digits']] },
        { t: 'The middle', n: 'With even spacing the mean and the median are the same number: the average of the two ends.',
          f: ['evenly-spaced-mean-median', 'mean-and-range'],
          see: [['midpoint-formula', 'a midpoint is the average of two ends']] },
        { t: 'The sum', n: 'A sum is always mean times count, so the middle value times the count gives the total.',
          f: ['sum-of-an-evenly-spaced-set', 'sum-of-consecutive-integers', 'gauss-sum-1-to-n'],
          see: [['arithmetic-sequence-sum', 'the same sum written as a sequence'], ['product-of-n-consecutive-integers', 'the same runs, multiplied']] },
        { t: 'Weighted averages and spread', n: 'Groups of different sizes pull the average toward the bigger group. Shifting every value moves the mean but not the spread.',
          f: ['weighted-average', 'mixture-table-equation', 'sd-shift-scale'],
          see: [['average-rate', 'average speed is weighted by time']] },
        { t: 'On a number line', n: 'Equally spaced tick marks are an evenly spaced list drawn out.',
          f: ['equally-spaced-tick-marks', 'tick-marks-with-an-unknown-gap', 'tick-marks-labeled-with-powers'],
          see: [['common-difference-ratio', 'the gap is a common difference'], ['factor-the-smallest-power', 'factoring a gap between powers']] }
      ]
    },
    {
      id: 'seq', title: 'Sequences and growth', short: 'Se\u00ADquences', hue: 305,
      blurb: 'Lists built by a rule. Adding the same amount each step gives a line. Multiplying by the same factor gives a curve.',
      groups: [
        { t: 'Rules for a sequence', n: 'A sequence is a function of the position n. An explicit rule jumps to any term. A recursive rule steps from the term before.',
          f: ['sequence-as-a-function', 'explicit-vs-recursive-rules', 'common-difference-ratio'],
          see: [['evaluate-f-k', 'finding a term is evaluating a function']] },
        { t: 'Arithmetic and geometric', n: 'Add the same amount each step, or multiply by the same factor each step.',
          f: ['arithmetic-sequence-sum', 'geometric-sequence-sum'],
          see: [['sum-of-an-evenly-spaced-set', 'an arithmetic sequence is an evenly spaced list'], ['count-terms-in-a-list', 'how many terms there are']] },
        { t: 'Growth models', n: 'Linear growth is an arithmetic sequence. Exponential growth is a geometric one.',
          f: ['linear-growth', 'exponential-growth-model'],
          see: [['simple-interest', 'simple interest grows in a line'], ['compound-interest', 'compound interest grows by a factor'], ['slope-intercept-form', 'linear growth is y = mx + b']] },
        { t: 'Sums that collapse', n: 'Write out the first few terms. Either a cycle appears or the middle terms cancel.',
          f: ['telescoping-sum', 'telescoping-product', 'repeat-or-cancel'],
          see: [['repeating-sequence-nth-term', 'when the terms repeat on a cycle']] }
      ]
    },
    {
      id: 'remain', title: 'Remainders and cycles', short: 'Re\u00ADmain\u00ADders & cycles', hue: 151,
      blurb: 'What is left over after dividing, and patterns that repeat on a fixed cycle. Both ask where a number sits inside its cycle.',
      groups: [
        { t: 'Remainders', n: 'Write x = dQ + r. The numbers that leave the same remainder form an evenly spaced list.',
          f: ['remainder-equation', 'numbers-with-a-given-remainder', 'remainder-arithmetic', 'decimal-part-gives-the-remainder', 'dividing-by-a-power-of-10', 'two-remainders-at-once'],
          see: [['count-terms-in-a-list', 'counting the numbers with a given remainder'], ['gcf-lcm-from-primes', 'two remainder lists line up every LCM']] },
        { t: 'Repeating cycles', n: 'Divide the position by the cycle length. The remainder says where you are in the cycle.',
          f: ['units-digit-of-a-power', 'repeating-sequence-nth-term', 'repeating-sequence-sum'],
          see: [['repeat-or-cancel', 'telling a cycle from a cancellation'], ['exponent-product-quotient', 'the powers being cycled']] }
      ]
    },
    {
      id: 'divis', title: 'Divisibility', short: 'Di\u00ADvis\u00ADi\u00ADbil\u00ADity', hue: 210,
      blurb: 'Whether one integer divides another, decided from its digits, from its prime factors, or from a run of consecutive integers.',
      groups: [
        { t: 'Digit tests', n: 'Quick checks read from the digits alone.',
          f: ['digit-sum-test-3-and-9', 'last-digits-test-4-and-8', 'alternating-sum-test-11'],
          see: [['dividing-by-a-power-of-10', 'the last digits are a remainder']] },
        { t: 'Divisibility with variables', n: 'x divides evenly by y only when x holds every prime of y at full power.',
          f: ['prime-containment-test', 'divisible-by-two-numbers', 'dividing-same-base-powers', 'reduced-fraction-rule'],
          see: [['prime-factorization-form', 'start from the prime factorization'], ['when-a-decimal-terminates', 'the same prime check on a denominator']] },
        { t: 'Consecutive integers', n: 'Any n integers in a row contain a multiple of every number up to n.',
          f: ['product-of-n-consecutive-integers', 'hidden-consecutive-products', 'runs-of-consecutive-evens'],
          see: [['sum-of-consecutive-integers', 'the same runs, added'], ['peeling-a-factorial', 'a factorial is a run of consecutive integers']] }
      ]
    },
    {
      id: 'primes', title: 'Primes and factors', short: 'Primes & factors', hue: 0,
      blurb: 'Break a number into primes and questions about its factors, multiples and roots turn into counting exponents.',
      groups: [
        { t: 'Prime factorization', n: 'Every integer above 1 is one product of primes. Find it once and reuse it.',
          f: ['prime-factorization-form', 'division-ladder', 'prime-test-up-to-n', 'factor-a-product-piecewise'],
          see: [['prime-count-inside-n', 'the primes inside a factorial']] },
        { t: 'Counting factors', n: 'Each factor picks an exponent for every prime, from 0 up to the full power.',
          f: ['number-of-factors', 'odd-even-prime-factor-counts'],
          see: [['counting-principle-and', 'choices multiply, as in the counting principle']] },
        { t: 'GCF and LCM', n: 'The lowest shared powers give the GCF. The highest powers give the LCM.',
          f: ['gcf-lcm-from-primes', 'gcf-times-lcm', 'neighbors-share-no-factors'],
          see: [['add-or-subtract-fractions', 'the LCM is the common denominator'], ['two-remainders-at-once', 'matching remainders repeat every LCM']] },
        { t: 'Perfect squares and cubes', n: 'A square has only even exponents. A cube has exponents that are multiples of 3.',
          f: ['perfect-square-cube-test', 'smallest-multiplier-to-a-square'],
          see: [['pull-out-perfect-powers', 'a square root halves the exponents']] }
      ]
    },
    {
      id: 'arith', title: 'Arithmetic moves', short: 'Arith\u00ADmetic moves', hue: 165,
      blurb: 'Signs, even and odd, order of operations and the distributive law. The small rules every other area leans on.',
      groups: [
        { t: 'Even, odd and sign', n: 'Parity and sign follow fixed rules, so you can predict them without computing.',
          f: ['even-odd-arithmetic', 'sign-of-a-product', 'even-powers-hide-the-sign'],
          see: [['square-root-both-sides', 'an even power hides the sign, so a root gives two answers'], ['flip-the-sign-on-a-negative', 'why negatives flip an inequality']] },
        { t: 'Order of operations', n: 'Grouping first, then powers, then multiply and divide, then add and subtract. A fraction bar is a grouping symbol.',
          f: ['order-of-operations', 'the-fraction-bar-groups'],
          see: [['tracing-an-algorithm', 'following steps in a fixed order']] },
        { t: 'Distribute and factor', n: 'One law run in two directions: multiply out, or pull a common factor back out.',
          f: ['distributive-property', 'factor-out-the-gcf', 'factor-before-you-cancel', 'minus-a-bracket-flips-signs', 'distribute-for-mental-math', 'squaring-a-number-ending-in-5'],
          see: [['difference-of-squares', 'special products are distribution, memorized'], ['factor-the-smallest-power', 'factoring a common power out of a sum']] }
      ]
    },
    {
      id: 'prob', title: 'Probability', short: 'Prob\u00ADa\u00ADbil\u00ADity', hue: 76,
      blurb: 'Favorable outcomes over all outcomes. The hard part is counting each side correctly.',
      groups: [
        { t: 'Core rules', n: 'And multiplies. Or adds, then removes the overlap. Not is 1 minus.',
          f: ['basic-probability', 'sample-space-sums-to-1', 'complement-at-least-one', 'and-or-rules', 'or-beats-and', 'complements-stay-independent', 'dependent-second-draw'],
          see: [['two-overlapping-sets', 'the or rule removes the same overlap as sets'], ['overlap-identity-probabilities', 'overlap questions asked with probabilities']] },
        { t: 'Several events', n: 'Find the chance of one order, then multiply by the number of orders that work.',
          f: ['orderings-one-ordering', 'at-least-k-scenario-sum', 'no-successes-in-n-trials', 'fake-complement-check'],
          see: [['repeats-circular-seating', 'counting the orders of a pattern'], ['at-least-k-of-n-direct', 'the same case split when counting']] },
        { t: 'Probability by counting', n: 'Count the ways that work and divide by all the ways.',
          f: ['combination-method', 'exactly-k-of-one-type', 'must-be-selected-items', 'must-not-be-selected-items', 'must-and-must-not-combined', 'one-named-item-gets-in', 'codes-with-repeats-allowed', 'no-repeated-digits'],
          see: [['combinations-order-ignored', 'the counts come from combinations'], ['must-be-chosen-items', 'the same restrictions when counting'], ['codes-with-and-without-repeats', 'counting the codes']] },
        { t: 'Probability with unknowns', n: 'A probability is a fraction, so it behaves like one in equations and comparisons.',
          f: ['probability-as-a-ratio', 'counts-need-two-equations', 'unknown-count-two-draws', 'fraction-rules-apply'],
          see: [['part-to-total-ratio', 'a probability is a part over a total'], ['quadratic-formula', 'two draws lead to a quadratic'], ['numbers-between-0-and-1', 'squaring a probability shrinks it']] }
      ]
    },
    {
      id: 'choose', title: 'Choosing and arranging', short: 'Choos\u00ADing & ar\u00ADrang\u00ADing', hue: 265,
      blurb: 'How many ways something can happen. Decide whether order matters, then multiply the steps and add the separate cases.',
      groups: [
        { t: 'Choose or arrange', n: 'If swapping two picks changes the outcome, order matters: arrange. If not, choose.',
          f: ['order-test-choose-vs-arrange', 'combinations-order-ignored', 'permutations-order-matters', 'combination-via-slots', 'mirror-combinations', 'unknown-index-in-ncx-ncy'],
          see: [['factorial-ratio-cancels', 'cancel the factorials before multiplying'], ['combination-method', 'the same counts as probabilities']] },
        { t: 'And multiplies, or adds', n: 'Steps done together multiply. Separate cases that cannot both happen add.',
          f: ['counting-principle-and', 'mutually-exclusive-or', 'exhaustive-pair-splits-the-total', 'at-least-k-of-n-direct', 'complement-count'],
          see: [['number-of-factors', 'counting factors multiplies choices too'], ['complement-at-least-one', 'at least one as a probability'], ['at-least-one-of-two-sets', 'at least one in overlapping sets']] },
        { t: 'Pairs', n: 'Handshakes, games and matchups all count pairs: n choose 2.',
          f: ['handshake-count', 'everyone-meets-everyone', 'solve-for-the-pool-size', 'solve-for-n-from-np2'],
          see: [['diagonals-of-an-n-gon', 'diagonals are pairs of corners'], ['zero-product-property', 'solving the quadratic for n']] }
      ]
    },
    {
      id: 'rules', title: 'Counting with rules', short: 'Count\u00ADing with rules', hue: 25,
      blurb: 'The same counting tools with conditions attached: who must be in, who must sit together, which digits are allowed.',
      groups: [
        { t: 'Selections with rules', n: 'Place the forced picks first, drop the banned ones, then choose the rest.',
          f: ['must-be-chosen-items', 'must-not-be-chosen-items', 'several-picks-from-several-groups', 'two-members-never-together'],
          see: [['must-be-selected-items', 'the same rules as probabilities'], ['complement-count', 'total minus the forbidden cases']] },
        { t: 'Arrangements with rules', n: 'Glue items that must touch into one block. For items that must be apart, subtract the glued count from the total.',
          f: ['items-that-must-be-together', 'items-that-must-be-apart', 'anchor-method', 'pattern-restricted-positions', 'repeats-circular-seating'],
          see: [['permutations-order-matters', 'the plain arrangement count'], ['peeling-a-factorial', 'simplifying the factorials']] },
        { t: 'Digits and codes', n: 'Fill the most restricted slot first, then multiply the choices for each slot.',
          f: ['leading-digit-is-never-0', 'most-restrictive-slot-first', 'split-digit-cases-and-add', 'codes-with-and-without-repeats'],
          see: [['count-terms-in-a-list', 'counting numbers in a range'], ['no-repeated-digits', 'codes as a probability'], ['two-digit-place-value', 'digits as place values']] },
        { t: 'Paths and shapes', n: 'A path is an arrangement of moves. A shape is a choice of points.',
          f: ['grid-paths', '3-d-grid-paths', 'routes-through-checkpoints', 'triangles-from-n-points', 'diagonals-of-an-n-gon'],
          see: [['combinations-order-ignored', 'choosing which moves go right'], ['everyone-meets-everyone', 'pairs of points']] }
      ]
    },
    {
      id: 'fact', title: 'Factorials and zeros', short: 'Fac\u00ADto\u00ADri\u00ADals & zeros', hue: 200,
      blurb: 'A factorial is one long product. Cancel it, factor it, and count the primes hidden inside it.',
      groups: [
        { t: 'Simplifying factorials', n: 'Peel off the largest terms until the rest cancels.',
          f: ['peeling-a-factorial', 'factorial-ratio-cancels', 'factor-a-sum-of-factorials'],
          see: [['combinations-order-ignored', 'counting formulas are ratios of factorials'], ['factor-out-the-gcf', 'pulling out a common factor']] },
        { t: 'Primes inside a factorial', n: 'Count how many multiples of p, p squared, p cubed fit under n.',
          f: ['prime-count-inside-n', 'prime-power-divisors-of-n'],
          see: [['prime-containment-test', 'what it takes to divide evenly'], ['greatest-integer-floor-symbol', 'the rounding down in each step']] },
        { t: 'Zeros', n: 'A trailing zero is one 2 paired with one 5. The fives run out first.',
          f: ['trailing-zeros-5-2-pairs', 'zeros-at-the-end-of-n', 'leading-zeros-of-1-x'],
          see: [['scientific-notation-form', 'powers of 10 set the zeros'], ['when-a-decimal-terminates', 'twos and fives in a denominator']] }
      ]
    },
    {
      id: 'sets', title: 'Overlapping sets', short: 'Over\u00ADlap\u00ADping sets', hue: 346,
      blurb: 'Groups that share members. Every question splits one total into just one group, two at once, all three, and none.',
      groups: [
        { t: 'Two groups', n: 'Adding the two group totals counts the overlap twice, so subtract it once.',
          f: ['two-overlapping-sets', 'overlapping-sets-only-form', 'only-count-from-a-set-total', 'either-a-or-b-from-only-counts', 'exactly-one-of-two-sets', 'at-least-one-of-two-sets'],
          see: [['and-or-rules', 'the or rule in probability removes the same overlap'], ['complement-count', 'at least one is the total minus none']] },
        { t: 'Three groups', n: 'Members of exactly two groups are counted twice and members of all three are counted three times. Take the extras out.',
          f: ['three-overlapping-sets', 'three-set-sum-of-regions', 'whole-circle-in-three-sets', 'pair-only-from-a-pair-count', 'exactly-two-of-three-sets'],
          see: [['exhaustive-pair-splits-the-total', 'cases that cover everything add to the total']] },
        { t: 'The grid method', n: 'Put one yes or no question on the rows and the other on the columns. Every row and column adds across to its total.',
          f: ['set-matrix-line-sums', 'algebra-in-the-grid', 'share-to-count', 'percents-with-no-total', 'fractions-with-no-total', 'max-min-cell-coupling', 'collapse-3-way-survey-data'],
          see: [['pick-100-for-an-unknown-base', 'picking 100 when no total is given'], ['gcf-lcm-from-primes', 'the LCM of the denominators as a total'], ['parts-plus-remainder-whole', 'parts adding back to the whole']] },
        { t: 'Overlap with probabilities', n: 'The same split works when each region is a probability and the total is 1.',
          f: ['overlap-identity-probabilities', 'four-region-form', 'or-via-neither', 'only-from-total'],
          see: [['complement-at-least-one', 'neither is the complement of at least one'], ['sample-space-sums-to-1', 'all regions add to 1']] }
      ]
    },
    {
      id: 'frac', title: 'Fractions and decimals', short: 'Frac\u00ADtions & dec\u00ADi\u00ADmals', hue: 178,
      blurb: 'Combining, comparing and converting parts of a whole, and how numbers between 0 and 1 behave.',
      groups: [
        { t: 'Operations', n: 'Common denominator to add. Straight across to multiply. Flip the second fraction to divide.',
          f: ['add-or-subtract-fractions', 'multiply-divide-fractions', 'complex-fractions', 'sum-of-two-reciprocals'],
          see: [['combined-work-rates-add', 'work rates are reciprocals that add'], ['gcf-lcm-from-primes', 'the LCM is the common denominator']] },
        { t: 'Comparing', n: 'Cross-multiply, or line both fractions up against a benchmark such as 1/2 or 1.',
          f: ['bow-tie-fraction-comparison', 'same-numerator-comparison', 'adding-to-top-and-bottom'],
          see: [['fraction-rules-apply', 'comparing two probabilities']] },
        { t: 'Decimals', n: 'A decimal is a fraction over a power of 10.',
          f: ['decimal-to-fraction', 'decimal-places-add', 'when-a-decimal-terminates'],
          see: [['decimal-part-gives-the-remainder', 'the decimal part is the remainder'], ['fraction-percent-decimal', 'moving between fractions, decimals and percents'], ['scientific-notation-form', 'tracking the decimal point']] },
        { t: 'Between 0 and 1', n: 'A number between 0 and 1 shrinks when squared and grows when rooted. Test one whenever a size or sign is unknown.',
          f: ['numbers-between-0-and-1', 'powers-and-reciprocal-of-a-fraction', 'powers-of-a-negative-fraction', 'multiplying-by-a-fraction-shrinks', 'test-1-2-and-2'],
          see: [['how-x-compares-to-x', 'how any power compares with its base'], ['test-a-for-all-property', 'testing numbers to break a claim']] },
        { t: 'Parts of a whole', n: 'The parts and whatever is left always add back to the whole.',
          f: ['parts-plus-remainder-whole'],
          see: [['part-to-total-ratio', 'a part over the total'], ['overlapping-sets-only-form', 'regions adding up to a total']] }
      ]
    },
    {
      id: 'pct', title: 'Percents', short: 'Per\u00ADcents', hue: 219,
      blurb: 'A percent is a fraction of 100. Most questions come down to choosing the right base and multiplying.',
      groups: [
        { t: 'Percent basics', n: 'Part, whole and rate: know two and the third follows.',
          f: ['fraction-percent-decimal', 'percent-of-a-number', 'a-is-what-percent-of-b', 'quotient-is-not-yet-a-percent', 'pick-100-for-an-unknown-base'],
          see: [['percents-with-no-total', 'the same pick 100 move in a set grid'], ['decimal-to-fraction', 'percent to fraction']] },
        { t: 'Translating the words', n: 'What percent becomes x/100, of becomes times, is becomes equals.',
          f: ['what-percent-becomes-x-100', 'variable-percent-of-a-quantity'],
          see: [['less-than-reverses-the-order', 'other phrases that need care']] },
        { t: 'More, less and change', n: 'A change is measured against the old value. Percent greater than and percent of differ by 100.',
          f: ['percent-more-or-less-than', 'percent-less-greater-as-percent-of', 'percent-change', 'multiple-vs-percent-greater'],
          see: [['formula-change-recipe', 'percent change of a whole formula'], ['percent-profit-on-cost', 'profit is a percent change on cost']] },
        { t: 'Changes in a row', n: 'Back to back changes multiply. They never add.',
          f: ['successive-percent-changes', 'undoing-a-discount-or-markup'],
          see: [['compound-interest', 'the same change repeated every period'], ['discount-plus-sales-tax', 'a discount followed by tax']] }
      ]
    },
    {
      id: 'money', title: 'Prices, profit and interest', short: 'Money', hue: 136,
      blurb: 'Percents applied to money: marking prices up and down, making a profit, and earning interest.',
      groups: [
        { t: 'Markup, discount and tax', n: 'Each one is a multiplier on the price: 1 plus or minus the percent.',
          f: ['markup-by-a-variable-percent', 'markdown-by-a-variable-percent', 'the-forgotten-1', 'discount-plus-sales-tax', 'sales-tax-total'],
          see: [['successive-percent-changes', 'multipliers stack by multiplying'], ['percent-more-or-less-than', 'the multiplier idea']] },
        { t: 'Profit', n: 'Profit is revenue minus cost, and percent profit is measured against cost.',
          f: ['percent-profit-on-cost', 'profit-as-a-multiple-of-cost', 'loss-is-negative-percent-profit', 'profit-and-break-even', 'total-cost-fixed-plus-variable'],
          see: [['quadratic-profit-or-revenue-model', 'when profit is a parabola'], ['percent-change', 'percent profit is a percent change']] },
        { t: 'Interest', n: 'Simple interest adds the same amount each period. Compound interest multiplies by the same factor.',
          f: ['simple-interest', 'compound-interest', 'rule-of-72'],
          see: [['linear-growth', 'simple interest is linear growth'], ['geometric-sequence-sum', 'compound interest is a geometric sequence']] }
      ]
    },
    {
      id: 'expo', title: 'Exponents', short: 'Ex\u00ADpo\u00ADnents', hue: 240,
      blurb: 'Rules for multiplying, dividing and comparing powers, and the traps that appear when powers are added.',
      groups: [
        { t: 'Core rules', n: 'Same base: add or subtract the exponents. Same exponent: combine the bases.',
          f: ['exponent-product-quotient', 'power-of-a-power', 'zero-negative-exponents', 'same-exponent-different-bases', 'powers-do-not-distribute-over'],
          see: [['roots-as-fractional-exponents', 'roots obey the same rules'], ['square-of-a-sum', 'what a squared sum really equals']] },
        { t: 'Solving and comparing', n: 'With the same base the exponents must match. With the same exponent, compare the bases.',
          f: ['equate-exponents-same-base', 'compare-giant-powers', 'factor-variable-powers'],
          see: [['compare-radicals-via-lcm', 'the same trick for roots'], ['prime-factorization-form', 'rewrite each base in primes first']] },
        { t: 'Adding powers', n: 'Powers combine by multiplying. To add them, factor out the smallest power.',
          f: ['adding-k-copies-of-a-power', 'factor-the-smallest-power', 'sum-of-powers-is-not-a', 'wrong-count-of-copies', 'difference-of-powers-factors'],
          see: [['factor-out-the-gcf', 'factoring out a common term'], ['tick-marks-labeled-with-powers', 'the same factoring on a number line']] },
        { t: 'Size and notation', n: 'Whether a power grows or shrinks depends on where the base sits against 0 and 1.',
          f: ['how-x-compares-to-x', 'scientific-notation-form'],
          see: [['numbers-between-0-and-1', 'powers of a fraction shrink'], ['exponential-growth-model', 'a power as a growth model'], ['units-digit-of-a-power', 'the last digit of a power']] }
      ]
    },
    {
      id: 'roots', title: 'Roots and radicals', short: 'Roots', hue: 36,
      blurb: 'Roots undo powers. They split over multiplying and dividing, and they are exponents written as fractions.',
      groups: [
        { t: 'Radical rules', n: 'Roots split over multiplying and dividing, never over adding.',
          f: ['multiply-divide-radicals', 'roots-do-not-split-over', 'pull-out-perfect-powers', 'even-root-gives-absolute-value'],
          see: [['perfect-square-cube-test', 'which numbers come out of a root cleanly'], ['absolute-value-is-distance', 'an even root is an absolute value']] },
        { t: 'Rationalizing', n: 'Clear a root from the bottom by multiplying by the root itself or by the conjugate.',
          f: ['rationalize-a-single-radical', 'conjugate-clears-a-two-term-root'],
          see: [['difference-of-squares', 'the conjugate is a difference of squares']] },
        { t: 'Radical equations', n: 'Undo a square with a root and keep both signs. Swap a root for a letter to get a quadratic.',
          f: ['square-root-both-sides', 'substitute-y-x'],
          see: [['zero-product-property', 'solving the quadratic that appears'], ['x-b-traps-x-between-bounds', 'the same step with an inequality']] },
        { t: 'Fractional exponents', n: 'A root is a fraction power, so every exponent rule carries over.',
          f: ['roots-as-fractional-exponents', 'nested-roots-multiply-indices', 'compare-radicals-via-lcm', 'roots-of-zeros-decimals'],
          see: [['power-of-a-power', 'multiplying the exponents'], ['default-domain', 'no negatives under an even root']] }
      ]
    },
    {
      id: 'quad', title: 'Quadratics and special products', short: 'Quad\u00ADrat\u00ADics', hue: 333,
      blurb: 'Equations with a squared term: how to solve them, the patterns that factor on sight, and where a parabola turns.',
      groups: [
        { t: 'Solving a quadratic', n: 'Set it equal to zero, then factor or use the formula. The discriminant says how many answers to expect.',
          f: ['zero-product-property', 'quadratic-formula', 'discriminant-how-many-roots', 'vieta-s-sum-product-of-roots'],
          see: [['if-then-solving-route', 'rate problems that end in a quadratic'], ['solve-for-the-pool-size', 'counting problems that end in one'], ['substitute-y-x', 'a hidden quadratic in a root']] },
        { t: 'Special products', n: 'Three patterns to recognize in both directions, expanded and factored.',
          f: ['square-of-a-sum', 'square-of-a-difference', 'difference-of-squares', 'cubes-of-a-binomial', 'opposite-over-opposite-1'],
          see: [['conjugate-clears-a-two-term-root', 'difference of squares with a root'], ['powers-do-not-distribute-over', 'the middle term people forget'], ['hidden-consecutive-products', 'factoring into consecutive integers']] },
        { t: 'Highest and lowest point', n: 'A parabola turns at x = −b/(2a). That is where a quadratic model peaks or bottoms out.',
          f: ['vertex-of-a-parabola', 'quadratic-profit-or-revenue-model', 'projectile-height-model'],
          see: [['floor-of-x-c', 'the simplest parabola and its lowest value'], ['profit-and-break-even', 'profit as revenue minus cost']] }
      ]
    },
    {
      id: 'ineq', title: 'Inequalities and absolute value', short: 'In\u00ADequal\u00ADi\u00ADties', hue: 59,
      blurb: 'Ranges of answers instead of single values. Solve like an equation, then decide which side of each boundary works.',
      groups: [
        { t: 'Inequality rules', n: 'Solve like an equation, but flip the sign when you multiply or divide by a negative.',
          f: ['flip-the-sign-on-a-negative', 'x-b-traps-x-between-bounds', 'x-b-splits-outward'],
          see: [['square-root-both-sides', 'the equation version of the same step'], ['sign-of-a-product', 'the sign rules behind the flip']] },
        { t: 'Absolute value', n: 'Absolute value is distance from zero, so every equation or inequality splits into two cases.',
          f: ['absolute-value-is-distance', 'solving-expr-k', 'expr-k-splits-inward', 'expr-k-splits-outward', 'triangle-inequalities'],
          see: [['even-root-gives-absolute-value', 'where absolute value comes from'], ['distance-on-a-shared-coordinate', 'distance along one axis']] },
        { t: 'Inequalities on a graph', n: 'Draw the boundary line, then shade the side that makes the inequality true.',
          f: ['linear-inequality-forms', 'dashed-vs-solid-boundary', 'shade-above-or-below', 'system-of-inequalities'],
          see: [['slope-intercept-form', 'the boundary is a line']] }
      ]
    },
    {
      id: 'lines', title: 'Lines and slope', short: 'Lines & slope', hue: 229,
      blurb: 'A line is a starting value plus a constant rate of change. Slope is that rate.',
      groups: [
        { t: 'Slope', n: 'Rise over run. The sign gives the direction and the size gives the steepness.',
          f: ['slope-of-a-line', 'steepness-is-slope', 'zero-vs-undefined-slope'],
          see: [['rate-is-a-ratio-of-two-units', 'a rate is a slope'], ['common-difference-ratio', 'a common difference is a slope']] },
        { t: 'Equation of a line', n: 'y = mx + b shows the slope and the y-intercept. Any other form rearranges into it.',
          f: ['slope-intercept-form', 'standard-form-of-a-line', 'intercepts-from-y-mx-b', 'points-from-an-equation', 'point-on-line-test', 'horizontal-vertical-line-equations'],
          see: [['linear-growth', 'linear growth is the same equation'], ['linear-inequality-forms', 'a line as the edge of an inequality'], ['range-of-a-line-ax-b', 'a line as a function']] },
        { t: 'Building a line', n: 'Two facts fix a line: two points, or one point and a slope.',
          f: ['what-determines-a-line', 'line-through-two-points'],
          see: [['counts-need-two-equations', 'two facts for two unknowns']] },
        { t: 'Parallel and perpendicular', n: 'Parallel lines share a slope. Perpendicular slopes multiply to −1.',
          f: ['parallel-lines', 'perpendicular-slopes', 'perpendicular-through-a-point'],
          see: [['reflection-over-y-x', 'flipping across a line']] }
      ]
    },
    {
      id: 'plane', title: 'Coordinate plane', short: 'Co\u00ADor\u00ADdi\u00ADnate plane', hue: 13,
      blurb: 'Where points sit, how far apart they are, and what flipping them over an axis does.',
      groups: [
        { t: 'Quadrants and axes', n: 'The signs of x and y name the quadrant. A line\'s slope and intercepts decide which quadrants it crosses.',
          f: ['quadrant-sign-table', 'points-on-the-axes', 'quadrants-a-sloped-line-crosses', 'quadrants-a-flat-line-crosses'],
          see: [['intercepts-from-y-mx-b', 'finding where a line crosses the axes'], ['graph-of-a-function', 'points on a graph']] },
        { t: 'Distance and midpoint', n: 'Distance is the Pythagorean theorem on the run and the rise. The midpoint averages each coordinate.',
          f: ['distance-formula', 'distance-via-right-triangle', 'distance-on-a-shared-coordinate', 'midpoint-formula', 'missing-endpoint-from-midpoint'],
          see: [['evenly-spaced-mean-median', 'the middle is the average of the ends'], ['absolute-value-is-distance', 'distance on a number line']] },
        { t: 'Reflections', n: 'A reflection flips a sign or swaps the two coordinates.',
          f: ['reflection-maps', 'reflection-over-y-x', 'two-axis-flips-origin'],
          see: [['perpendicular-slopes', 'lines at right angles']] }
      ]
    },
    {
      id: 'units', title: 'Ratios, units and scaling', short: 'Ratios & units', hue: 319,
      blurb: 'Turning words into math, converting units, and seeing what happens to an answer when the inputs change.',
      groups: [
        { t: 'Words into math', n: 'Translate one phrase at a time, and watch for the phrases that reverse the order.',
          f: ['less-than-reverses-the-order', 'part-to-total-ratio', 'two-digit-place-value'],
          see: [['what-percent-becomes-x-100', 'translating percent sentences'], ['probability-as-a-ratio', 'a probability read as a ratio']] },
        { t: 'Unit conversions', n: 'Multiply by a fraction equal to 1 so the old unit cancels. Square or cube the factor for area and volume.',
          f: ['conversion-factor-equals-1', 'from-unit-in-the-denominator', 'chained-conversions', 'squared-cubic-unit-factors', 'area-volume-units'],
          see: [['units-cancel-across-a-row', 'units cancelling in a rate table']] },
        { t: 'When the inputs change', n: 'Write the formula before and after, then compare. A squared input scales by the square.',
          f: ['formula-change-recipe', 'scaling-a-squared-input', 'product-formula-several-inputs', 'increase-by-a-factor-of-f', 'decrease-by-a-factor-of-f', 'how-many-times-what-percent-of'],
          see: [['percent-change', 'measuring the change as a percent'], ['multiple-vs-percent-greater', 'times as many against percent greater'], ['headcount-change-proportion', 'scaling a crew of workers']] }
      ]
    },
    {
      id: 'rates', title: 'Rates: distance, speed and time', short: 'Rates', hue: 47,
      blurb: 'Distance equals rate times time. Every travel problem is that one relationship, filled in a row at a time.',
      groups: [
        { t: 'Distance, rate and time', n: 'One relationship in three forms. Give each traveler or leg its own row and fill in what you know.',
          f: ['distance-rate-time', 'rate-table', 'rate-is-a-ratio-of-two-units', 'units-cancel-across-a-row', 'travel-time-from-clock-times', 'time-across-time-zones', 'fuel-efficiency'],
          see: [['work-rate-time', 'work uses the same relationship'], ['conversion-factor-equals-1', 'converting units first']] },
        { t: 'Average speed', n: 'Average speed is total distance over total time. It is the plain average of the speeds only when the times match.',
          f: ['average-rate', 'two-leg-average-speed', 'out-and-back-average-speed', 'total-time-from-an-average-speed', 'when-averaging-speeds-is-legal'],
          see: [['weighted-average', 'an average weighted by time']] },
        { t: 'What if the speed changes', n: 'Write the trip twice, once as planned and once as changed, and set the distances equal.',
          f: ['if-then-rate-set-up', 'if-then-solving-route', 'rephrase-a-yes-no-rate-question'],
          see: [['quadratic-formula', 'the quadratic this leads to'], ['takes-x-minutes-longer', 'the same set-up for work']] },
        { t: 'Currents and wind', n: 'A current adds to your speed one way and takes it away the other.',
          f: ['speed-with-or-against-a-current', 'round-trip-in-a-current'],
          see: [['opposing-workers-subtract', 'rates that work against each other']] }
      ]
    },
    {
      id: 'chase', title: 'Two travelers', short: 'Two trav\u00ADel\u00ADers', hue: 287,
      blurb: 'Two things moving at once. Going opposite ways their speeds add. Going the same way only the difference counts.',
      groups: [
        { t: 'Toward each other or apart', n: 'Moving in opposite directions, the speeds add and so do the distances.',
          f: ['converging-diverging-distances-add', 'separation-speed', 'staggered-departure-times', 'comparative-rates-faster-times-percent', 'round-trip-legs'],
          see: [['combined-work-rates-add', 'two workers on one job add the same way'], ['rate-table', 'one row per traveler']] },
        { t: 'Catching up', n: 'Moving the same way, the gap closes at the difference of the speeds.',
          f: ['catch-up-equation', 'catch-up-and-pass-distance', 'catch-up-and-pass-time', 'catch-up-and-wait-times'],
          see: [['opposing-workers-subtract', 'a net rate is a difference too']] }
      ]
    },
    {
      id: 'work', title: 'Work', short: 'Work', hue: 121,
      blurb: 'Work equals rate times time. A job done in x hours means a rate of 1/x per hour, and rates add.',
      groups: [
        { t: 'One worker', n: 'A job that takes x hours is done at 1/x of the job per hour.',
          f: ['work-rate-time', 'rate-from-a-stated-job', 'fraction-done-after-a-time', 'unknown-solo-time', 'the-work-table'],
          see: [['distance-rate-time', 'the same relationship as distance']] },
        { t: 'Working together', n: 'Rates add. Times do not.',
          f: ['combined-work-rates-add', 'works-add-on-a-shared-job', 'one-worker-stops-early', 'share-of-a-joint-job', 'pairwise-rates-team-rate'],
          see: [['sum-of-two-reciprocals', 'adding 1/a and 1/b'], ['separation-speed', 'speeds that add']] },
        { t: 'Working against each other', n: 'A drain or a leak is a negative rate.',
          f: ['opposing-workers-subtract'],
          see: [['catch-up-and-pass-time', 'closing a gap at a rate difference'], ['speed-with-or-against-a-current', 'a current working against you']] },
        { t: 'Faster, slower and more workers', n: 'Turn each comparison into a rate first, then add the rates.',
          f: ['rate-as-a-multiple', 'takes-x-minutes-longer', 'x-percent-fewer-minutes', 'headcount-change-one-worker-rate', 'headcount-change-proportion'],
          see: [['comparative-rates-faster-times-percent', 'the same comparisons for speed'], ['zero-product-property', 'the quadratic that can appear']] }
      ]
    },
    {
      id: 'func', title: 'Functions and symbols', short: 'Func\u00ADtions', hue: 189,
      blurb: 'A function is a rule that turns an input into an output. Odd symbols and step lists are functions in disguise.',
      groups: [
        { t: 'Function notation', n: 'f(x) is a rule. Whatever sits in the brackets replaces every x.',
          f: ['evaluate-f-k', 'f-anything-substitution', 'compound-functions-inside-out', 'test-a-for-all-property', 'verbally-defined-functions', 'graph-of-a-function'],
          see: [['sequence-as-a-function', 'a sequence is a function of n'], ['points-from-an-equation', 'plotting inputs against outputs']] },
        { t: 'Domain and range', n: 'The domain is every input allowed. The range is every output possible.',
          f: ['default-domain', 'range-of-x-b', 'range-of-x-c', 'range-of-a-line-ax-b', 'range-by-max-min-gaps', 'floor-of-x-c'],
          see: [['vertex-of-a-parabola', 'where a parabola reaches its limit'], ['even-root-gives-absolute-value', 'what an even root can return']] },
        { t: 'Made-up symbols and step lists', n: 'A strange symbol is a function in disguise. Follow its definition exactly, one step at a time.',
          f: ['custom-symbol-function', 'two-slot-operation', 'greatest-integer-floor-symbol', 'tracing-an-algorithm', 'net-effect-of-an-algorithm'],
          see: [['order-of-operations', 'doing the steps in the right order'], ['prime-count-inside-n', 'the floor symbol at work']] }
      ]
    }
  ]
};
