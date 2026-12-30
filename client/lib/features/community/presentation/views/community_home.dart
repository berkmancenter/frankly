import 'dart:math';

import 'package:client/core/widgets/proxied_image.dart';
import 'package:client/features/auth/utils/auth_utils.dart';
import 'package:client/core/widgets/constrained_body.dart';
import 'package:flutter/material.dart';
import 'package:client/features/community/data/providers/community_permissions_provider.dart';
import 'package:client/features/events/features/create_event/presentation/views/create_event_dialog.dart';
import 'package:client/features/community/presentation/widgets/about_section.dart';
import 'package:client/features/community/presentation/widgets/event_card.dart';
import 'package:client/features/community/presentation/widgets/edit_community_button.dart';
import 'package:client/features/community/data/providers/community_home_provider.dart';
import 'package:client/features/community/data/providers/community_provider.dart';
import 'package:client/features/community/presentation/views/app_share.dart';
import 'package:client/features/community/presentation/widgets/share_section.dart';
import 'package:client/features/community/presentation/widgets/donate_widget.dart';
import 'package:client/core/widgets/empty_page_content.dart';
import 'package:client/features/community/presentation/widgets/community_membership_button.dart';
import 'package:client/core/widgets/custom_stream_builder.dart';
import 'package:client/core/localization/localization_helper.dart';
import 'package:client/core/widgets/buttons/thick_outline_button.dart';
import 'package:client/config/environment.dart';
import 'package:client/services.dart';
import 'package:client/styles/styles.dart';
import 'package:client/core/utils/error_utils.dart';
import 'package:client/core/utils/extensions.dart';
import 'package:client/core/widgets/height_constained_text.dart';
import 'package:client/core/widgets/stream_utils.dart';
import 'package:data_models/analytics/analytics_entities.dart';
import 'package:data_models/utils/share_type.dart';
import 'package:data_models/events/event.dart';
import 'package:data_models/community/community.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart' as url_launcher;

class CommunityHome extends StatefulWidget {
  const CommunityHome._();

  static Widget create() {
    return ChangeNotifierProvider(
      create: (context) => CommunityHomeProvider(
        communityProvider: context.read<CommunityProvider>(),
      ),
      child: CommunityHome._(),
    );
  }

  @override
  _CommunityHomeState createState() => _CommunityHomeState();
}

class _CommunityHomeState extends State<CommunityHome> {
  int _eventsToShow = 20;
  final int _eventCountIncrement = 5;

  Community get community => Provider.of<CommunityProvider>(context).community;

  @override
  void initState() {
    context.read<CommunityHomeProvider>().initialize();
    super.initState();
  }

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: MemoizedStreamBuilder<bool>(
        streamGetter: () =>
            context.read<CommunityProvider>().donationsEnabled().asStream(),
        keys: [community.id],
        builder: (context, showDonations) => Column(
          children: [
            if (responsiveLayoutService.isMobile(context))
              ..._mobileLayout(showDonations!)
            else
              ..._desktopLayout(showDonations!),
          ],
        ),
      ),
    );
  }

  List<Widget> _mobileLayout(bool showDonations) => [
        if (MediaQuery.of(context).size.width > AppSize.kMaxCarouselSize)
          SizedBox(height: 30),
        Stack(
          children: [
            Center(
              child: Container(
                clipBehavior:
                    MediaQuery.of(context).size.width > AppSize.kMaxCarouselSize
                        ? Clip.hardEdge
                        : Clip.none,
                decoration:
                    MediaQuery.of(context).size.width > AppSize.kMaxCarouselSize
                        ? BoxDecoration(borderRadius: BorderRadius.circular(10))
                        : null,
                constraints: BoxConstraints(maxWidth: AppSize.kMaxCarouselSize),
                child: _CommunityDetailWidget(community: community),
              ),
            ),
            if (Provider.of<CommunityPermissionsProvider>(context)
                .canEditCommunity)
              Align(
                alignment: Alignment.topRight,
                child: Padding(
                  padding: const EdgeInsets.all(20.0),
                  child: EditCommunityButton(),
                ),
              ),
          ],
        ),
        ConstrainedBody(
          maxWidth: 524,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(height: 30),
              _buildEvents(),
              SizedBox(height: 30),
              if (!isNullOrEmpty(community.description)) ...[
                CommunityHomeAboutSection(community: community),
                SizedBox(height: 30),
              ],
              _buildContactUsSection(showDonations),
              SizedBox(height: 30),
            ],
          ),
        ),
      ];

  List<Widget> _desktopLayout(bool showDonations) => [
        ConstrainedBody(
          child: Column(
            children: [
              SizedBox(
                height: 48,
              ),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: _buildLeftSideOfDesktop(showDonations),
                  ),
                  SizedBox(width: 52),
                  Expanded(
                    child: _buildRightSideOfDesktop(),
                  ),
                ],
              ),
            ],
          ),
        ),
        SizedBox(height: 100),
      ];

  Widget _buildLeftSideOfDesktop(bool showDonations) {
    return Column(
      children: [
        Container(
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(10)),
          clipBehavior: Clip.hardEdge,
          child: _CommunityDetailWidget(community: community),
        ),
        SizedBox(height: 30),
        if (!isNullOrEmpty(community.description)) ...[
          CommunityHomeAboutSection(community: community),
          SizedBox(height: 20),
        ],
        _buildContactUsSection(showDonations),
        SizedBox(height: 30),
      ],
    );
  }

  Widget _buildRightSideOfDesktop() => Column(
        children: [
          _buildEvents(),
        ],
      );

  Widget _buildEngagementButtons(bool showDonation) {
    return Align(
      alignment: Alignment.centerLeft,
      child: Wrap(
        children: [
          if (!userDataService.isMember(communityId: community.id)) ...[
            CommunityMembershipButton(
              community,
            ),
            SizedBox(width: 12),
          ],
          if (showDonation)
            ThickOutlineButton(
              text: context.l10n.donate,
              eventName: 'donate_pressed',
              backgroundColor: Colors.white,
              onPressed: () => guardSignedIn(
                () => DonateWidget(
                  community: CommunityProvider.read(context).community,
                  headline: 'Donate to keep the conversation going!',
                  subHeader:
                      'Support ${CommunityProvider.read(context).community.name}!',
                ).show(),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildShare() {
    final title = Provider.of<CommunityProvider>(context).community.name;
    final subject = 'Join $title on ${Environment.appName}';
    final body = 'Hey, check out $title on ${Environment.appName}!';
    final shareData = AppShareData(subject: subject, body: body);

    return ShareSection(
      iconColor: Theme.of(context).colorScheme.primary,
      iconBackgroundColor: null,
      url: shareData.pathToPage,
      body: body,
      subject: subject,
      wrapIcons: false,
      buttonPadding: 0,
      size: 39,
      iconSize: 16,
      shareCallback: (ShareType type) {
        analytics.logEvent(
          AnalyticsPressShareCommunityLinkEvent(
            communityId: community.id,
            shareType: type,
          ),
        );
      },
    );
  }

  Widget _buildEvents() {
    return CustomStreamBuilder<List<Event>>(
      entryFrom: '_CommunityHomeState._buildEvents',
      stream: Provider.of<CommunityHomeProvider>(context).eventsStream,
      errorMessage: context.l10n.errorLoadingEventsRefresh,
      builder: (_, events) {
        if (events == null || events.isEmpty) {
          if (Provider.of<CommunityPermissionsProvider>(context)
              .canEditCommunity) {
            return _buildEmptyEventAdminButton();
          } else if (Provider.of<CommunityPermissionsProvider>(context)
              .canCreateEvent) {
            return EmptyPageContent(
              type: EmptyPageType.events,
              onButtonPress: () => CreateEventDialog.show(context),
            );
          } else {
            return EmptyPageContent(type: EmptyPageType.events);
          }
        } else {
          return Column(
            children: [
              Align(
                alignment: Alignment.centerLeft,
                child: HeightConstrainedText(
                  context.l10n.upcomingEvents,
                  style: AppTextStyle.headline4.copyWith(
                    color: context.theme.colorScheme.secondary,
                  ),
                ),
              ),
              SizedBox(height: 10),
              for (var i = 0; i < min(events.length, _eventsToShow); i++) ...[
                EventCard(events[i]),
                SizedBox(height: 20),
              ],
              if (events.length > _eventsToShow)
                Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    GestureDetector(
                      onTap: () {
                        setState(
                          () => _eventsToShow += _eventCountIncrement,
                        );
                      },
                      child: Container(
                        width: 150,
                        height: 40,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(),
                        ),
                        alignment: Alignment.center,
                        child: HeightConstrainedText(
                          context.l10n.seeMoreEvents,
                          style: AppTextStyle.eyebrowSmall,
                        ),
                      ),
                    ),
                  ],
                ),
            ],
          );
        }
      },
    );
  }

  Widget _buildEmptyEventAdminButton() => MemoizedStreamBuilder<bool>(
        keys: [community.id],
        streamGetter: () => firestoreEventService.communityHasEvents(
          communityId: community.id,
        ),
        builder: (context, communityHasEvents) {
          return EmptyPageContent(
            type: EmptyPageType.events,
            subtitleText: (communityHasEvents ?? true)
                ? context.l10n.noEventsFound
                : context.l10n.createYourFirstEvent,
            onButtonPress: () => CreateEventDialog.show(context),
          );
        },
      );

  Widget _buildContactUsSection(bool showDonations) {
    final email = community.contactEmail;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Keep the share row first so adding or removing the optional
        // contact email below it does not move the sharing links. The Row
        // keeps ShareSection at its intrinsic width, as before.
        Row(
          children: [
            _buildShare(),
          ],
        ),
        if (email != null && email.isNotEmpty) ...[
          SizedBox(height: 20),
          Text(
            context.l10n.contact,
            style: AppTextStyle.headline4
                .copyWith(color: context.theme.colorScheme.secondary),
          ),
          SizedBox(height: 10),
          GestureDetector(
            onTap: () => url_launcher.launch('mailto:$email'),
            child: Text(
              email,
              style: AppTextStyle.bodyMedium
                  .copyWith(color: context.theme.colorScheme.secondary),
            ),
          ),
        ],
        SizedBox(height: 30),
        _buildEngagementButtons(showDonations),
      ],
    );
  }
}

class _CommunityDetailWidget extends StatelessWidget {
  const _CommunityDetailWidget({required this.community, Key? key})
      : super(key: key);

  final Community community;

  // Carousel is half the screen width on desktop.
  double _carouselSize(BuildContext context) =>
      responsiveLayoutService.isMobile(context)
          ? min(MediaQuery.of(context).size.width, AppSize.kMaxCarouselSize)
          : min(
              (MediaQuery.of(context).size.width - 100) / 2,
              AppSize.kMaxCarouselSize,
            );

  @override
  Widget build(BuildContext context) {
    final size = _carouselSize(context);

    return Center(
      child: SizedBox(
        width: min(MediaQuery.of(context).size.width, 1400),
        height: size,
        child: AspectRatio(
          aspectRatio: 1,
          child: Stack(
            fit: StackFit.expand,
            children: [
              Container(
                color: context.theme.colorScheme.primary,
              ),
              Padding(
                padding: const EdgeInsets.all(24.0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (community.profileImageUrl != null)
                      ProxiedImage(
                        community.profileImageUrl!,
                        borderRadius: BorderRadius.circular(200),
                        width: max(min(200, (size - 300)), 80),
                      ),
                    SizedBox(height: 24),
                    Text(
                      community.name ?? '',
                      style: context.theme.textTheme.headlineMedium!.copyWith(
                        color: context.theme.colorScheme.onPrimary,
                      ),
                      textAlign: TextAlign.center,
                    ),
                    if (community.tagLine != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 16.0),
                        child: Text(
                          community.tagLine!,
                          style: context.theme.textTheme.titleMedium!.copyWith(
                            color: context.theme.colorScheme.onPrimary,
                          ),
                          textAlign: TextAlign.center,
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
