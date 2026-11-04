import React from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import { DateSelectArg, EventClickArg } from '@fullcalendar/core';
import { CalendarDisplayEvent } from '../../types/models';

interface CalendarViewProps {
  displayEvents: CalendarDisplayEvent[];
  onTriggerUnimplemented: (featureName?: string) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  displayEvents,
  onTriggerUnimplemented
}) => {
  const handleDateSelect = (selectInfo: DateSelectArg) => {
    selectInfo.view.calendar.unselect();
    onTriggerUnimplemented('Tạo sự kiện trên ô lịch');
  };

  const handleEventClick = (_clickInfo: EventClickArg) => {
    onTriggerUnimplemented('Xem chi tiết / Sửa / Xóa sự kiện');
  };

  return (
    <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        initialView="dayGridMonth"
        headerToolbar={{
          left: 'prev,next today',
          center: 'title',
          right: 'dayGridMonth,timeGridWeek,timeGridDay'
        }}
        buttonText={{
          today: 'Hôm nay',
          month: 'Tháng',
          week: 'Tuần',
          day: 'Ngày'
        }}
        selectable={true}
        selectMirror={true}
        editable={false}
        dayMaxEvents={true}
        weekends={true}
        events={displayEvents}
        select={handleDateSelect}
        eventClick={handleEventClick}
        height="auto"
        contentHeight={680}
      />
    </div>
  );
};
