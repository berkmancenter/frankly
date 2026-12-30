import 'package:client/core/widgets/buttons/action_button.dart';
import 'package:client/styles/styles.dart';
import 'package:flutter/material.dart';

/// Bottom bar holding the community profile save button.
///
/// The opaque backing spans the full width of the tab content so page
/// content scrolling underneath never shows through or sits under the
/// button. Used as a [Scaffold.bottomNavigationBar], it also reserves
/// layout space, so the button cannot cover page content.
class SaveButtonBar extends StatelessWidget {
  final String saveLabel;
  final VoidCallback onSave;

  const SaveButtonBar({
    super.key,
    required this.saveLabel,
    required this.onSave,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      color: context.theme.colorScheme.surface,
      child: SafeArea(
        top: false,
        child: Padding(
          // 26px side padding per the design note for this bar.
          padding: const EdgeInsets.symmetric(horizontal: 26, vertical: 12),
          child: Align(
            alignment: Alignment.centerRight,
            child: ActionButton(
              onPressed: onSave,
              text: saveLabel,
              color: Theme.of(context).primaryColor,
            ),
          ),
        ),
      ),
    );
  }
}
