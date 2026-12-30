import 'package:client/features/admin/presentation/widgets/save_button_bar.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('save button sits on an opaque backing with 26px side padding',
      (tester) async {
    var saves = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: const Text('Page content'),
          bottomNavigationBar: SaveButtonBar(
            saveLabel: 'Save',
            onSave: () => saves++,
          ),
        ),
      ),
    );

    // The backing spans the full width and is opaque, so content
    // scrolling underneath cannot show through around the button.
    final backing = tester.widget<Container>(
      find.descendant(
        of: find.byType(SaveButtonBar),
        matching: find.byType(Container),
      ),
    );
    expect(backing.color, isNotNull);
    expect(backing.color!.a, 1.0);
    expect(
      tester.getSize(find.byType(SaveButtonBar)).width,
      tester.getSize(find.byType(Scaffold)).width,
    );

    // The button is right aligned with 26px of side padding.
    final scaffoldRight = tester.getTopRight(find.byType(Scaffold)).dx;
    final buttonRight = tester.getTopRight(find.text('Save')).dx;
    expect(buttonRight, lessThan(scaffoldRight - 26));

    await tester.tap(find.text('Save'));
    await tester.pump();
    expect(saves, 1);
  });
}
