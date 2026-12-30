import 'package:client/core/widgets/height_constained_text.dart';
import 'package:client/styles/styles.dart';
import 'package:flutter/material.dart';

/// Countdown timer for the current agenda item, shown next to its title.
///
/// The timer sits in a fixed width cell, so long values (negative times, or
/// times with hours) and large user text scales used to wrap onto a second
/// line. The text is kept on one line and scaled down to fit the cell
/// instead, mirroring the post-video timer in
/// `meeting_guide_card_item_video.dart`.
class AgendaItemTimer extends StatelessWidget {
  /// Width of the cell the timer is laid out in.
  static const double width = 120;

  /// The already formatted time to display, for example `-01:23:45`.
  final String formattedTime;

  /// Whether the agenda item is over its allotted time. Overdue timers are
  /// shown in the theme error color.
  final bool isNegative;

  const AgendaItemTimer({
    Key? key,
    required this.formattedTime,
    required this.isNegative,
  }) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      child: FittedBox(
        fit: BoxFit.scaleDown,
        // Keep the timer right aligned in its cell, as it was before
        // scaling was introduced, instead of centering shorter values.
        alignment: Alignment.centerRight,
        child: HeightConstrainedText(
          formattedTime,
          maxLines: 1,
          softWrap: false,
          style: AppTextStyle.body.copyWith(
            color: isNegative
                ? context.theme.colorScheme.error
                : context.theme.colorScheme.onSurface,
          ),
        ),
      ),
    );
  }
}
