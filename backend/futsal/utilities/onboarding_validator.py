"""
Centralized onboarding validation for futsal venues.

Single source of truth for:
- What fields are required per step
- Whether each step is complete
- What's missing overall
- Which step to resume from

Used by both:
- GET  /futsal/me/onboarding-checklist/  (read-only check)
- POST /futsal/me/onboarding-complete/   (validate + activate)
"""


def validate_onboarding(futsal):
    """
    Validate the onboarding status of a futsal venue.
    Returns a dict with full checklist, completed steps, current step, and missing fields.
    
    Steps:
        1. Profile basics — name, description, location, contact_phone, contact_email
        2. Pricing — price_per_hour required; if min_booking_payment > 0 then qr_code required
        3. Main image — main_image_file_id required (gallery images are optional)
        4. Schedule — all 7 days must be populated (is_active=False is fine)
    
    Args:
        futsal: Futsal instance (with prefetched 'images' and 'weekly_schedules')
        
    Returns:
        dict with keys:
            - is_onboarding_complete (bool)
            - can_complete_onboarding (bool)
            - current_step (int, 1-4)
            - completed_steps (int, 0-4)
            - total_steps (int, always 4)
            - checklist (dict with step details)
            - missing_fields (list of str)
    """
    
    # ── Step 1: Profile basics ──
    has_name = bool(futsal.name and futsal.name.strip())
    has_description = bool(futsal.description and futsal.description.strip())
    has_location = bool(futsal.location and futsal.location.strip())
    has_contact_phone = bool(futsal.contact_phone and futsal.contact_phone.strip())
    has_contact_email = bool(futsal.contact_email and futsal.contact_email.strip())
    
    step_1_done = all([has_name, has_description, has_location, has_contact_phone, has_contact_email])
    
    # ── Step 2: Pricing ──
    has_price = futsal.price_per_hour is not None and futsal.price_per_hour > 0
    has_min_payment = futsal.min_booking_payment is not None and futsal.min_booking_payment > 0
    has_qr_code = bool(futsal.qr_code_file_id)
    # QR code is required only if min_booking_payment > 0
    qr_required = has_min_payment
    qr_satisfied = (not qr_required) or has_qr_code
    
    step_2_done = has_price and qr_satisfied
    
    # ── Step 3: Main image ──
    has_main_image = bool(futsal.main_image_file_id)
    image_count = futsal.images.count()
    
    step_3_done = has_main_image
    
    # ── Step 4: Schedule — all 7 days must be populated ──
    schedule_days = set(
        futsal.weekly_schedules.values_list('day_of_week', flat=True)
    )
    total_schedule_days = len(schedule_days)
    active_days = futsal.weekly_schedules.filter(is_active=True).count()
    all_7_days_set = total_schedule_days == 7
    
    step_4_done = all_7_days_set
    
    # ── Collect missing fields ──
    missing_fields = []
    
    # Step 1
    if not has_name: missing_fields.append('name')
    if not has_description: missing_fields.append('description')
    if not has_location: missing_fields.append('location')
    if not has_contact_phone: missing_fields.append('contact_phone')
    if not has_contact_email: missing_fields.append('contact_email')
    
    # Step 2
    if not has_price: missing_fields.append('price_per_hour')
    if qr_required and not has_qr_code:
        missing_fields.append('qr_code_file_id (required when min_booking_payment > 0)')
    
    # Step 3
    if not has_main_image: missing_fields.append('main_image_file_id')
    
    # Step 4
    if not all_7_days_set:
        missing_days = [d for d in range(7) if d not in schedule_days]
        day_names = {0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat'}
        missing_day_names = ', '.join(day_names[d] for d in missing_days)
        missing_fields.append(f'weekly_schedule (missing: {missing_day_names})')
    
    # ── Determine current step (first incomplete) ──
    if not step_1_done:
        current_step = 1
    elif not step_2_done:
        current_step = 2
    elif not step_3_done:
        current_step = 3
    elif not step_4_done:
        current_step = 4
    else:
        current_step = 4  # All done
    
    all_required_done = len(missing_fields) == 0
    completed_steps = sum([step_1_done, step_2_done, step_3_done, step_4_done])
    
    checklist = {
        'is_onboarding_complete': futsal.is_onboarding_complete,
        'can_complete_onboarding': all_required_done and not futsal.is_onboarding_complete,
        'current_step': current_step,
        'profile': {
            'step': 1,
            'name': has_name,
            'description': has_description,
            'location': has_location,
            'contact_phone': has_contact_phone,
            'contact_email': has_contact_email,
            'all_done': step_1_done,
        },
        'pricing': {
            'step': 2,
            'price_per_hour': has_price,
            'min_booking_payment': has_min_payment,
            'qr_code': has_qr_code,
            'qr_code_required': qr_required,
            'all_done': step_2_done,
        },
        'main_image': {
            'step': 3,
            'has_main_image': has_main_image,
            'gallery_count': image_count,
            'all_done': step_3_done,
        },
        'schedule': {
            'step': 4,
            'days_configured': total_schedule_days,
            'days_required': 7,
            'active_days': active_days,
            'all_7_set': all_7_days_set,
            'all_done': step_4_done,
        },
        'missing_fields': missing_fields,
    }
    
    return {
        'checklist': checklist,
        'completed_steps': completed_steps,
        'total_steps': 4,
        'current_step': current_step,
        'all_required_done': all_required_done,
        'missing_fields': missing_fields,
    }
