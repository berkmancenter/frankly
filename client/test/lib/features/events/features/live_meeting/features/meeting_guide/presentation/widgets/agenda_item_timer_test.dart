import 'package:client/features/events/features/live_meeting/features/meeting_guide/presentation/widgets/agenda_item_timer.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('AgendaItemTimer', () {
    Future<void> pumpTimer(
      WidgetTester tester, {
      required String formattedTime,
      bool isNegative = false,
      double textScaleFactor = 1,
    }) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: MediaQuery(
              data: MediaQueryData(
                textScaler: TextScaler.linear(textScaleFactor),
              ),
              child: Align(
                alignment: Alignment.topLeft,
                child: AgendaItemTimer(
                  formattedTime: formattedTime,
                  isNegative: isNegative,
                ),
              ),
            ),
          ),
        ),
      );
    }

    testWidgets('long negative time stays on one line', (tester) async {
      await pumpTimer(tester, formattedTime: '-12:34:56', isNegative: true);

      expect(tester.takeException(), isNull);
      final text = tester.widget<Text>(find.text('-12:34:56'));
      expect(text.softWrap, isFalse);
      // One line of the 16px body style at 1.5 height is 24 logical pixels.
      // A wrapped timer would be at least twice that tall.
      expect(
        tester.getSize(find.byType(AgendaItemTimer)).height,
        lessThanOrEqualTo(24),
      );
      expect(
        tester.getSize(find.byType(AgendaItemTimer)).width,
        AgendaItemTimer.width,
      );
    });

    testWidgets('short negative time stays on one line at 2x text scale',
        (tester) async {
      await pumpTimer(
        tester,
        formattedTime: '-01:23',
        isNegative: true,
        textScaleFactor: 2,
      );

      expect(tester.takeException(), isNull);
      // Scaled down to fit the cell rather than wrapping: the height stays
      // within a single (unscaled) line instead of growing to two lines at
      // 2x scale.
      expect(
        tester.getSize(find.byType(AgendaItemTimer)).height,
        lessThanOrEqualTo(24),
      );
    });

    testWidgets('timer is right aligned in its cell', (tester) async {
      await pumpTimer(tester, formattedTime: '01:23');

      final fittedBox = tester.widget<FittedBox>(find.byType(FittedBox));
      expect(fittedBox.fit, BoxFit.scaleDown);
      expect(fittedBox.alignment, Alignment.centerRight);
      // The text ends flush with the right edge of the cell.
      expect(
        tester.getTopRight(find.text('01:23')).dx,
        tester.getTopRight(find.byType(AgendaItemTimer)).dx,
      );
    });
  });
}
