
'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Edit, Trash, Calendar } from 'lucide-react';
import Link from 'next/link';

import { EmptyState } from '@/components/empty-state';
import { trpc, RouterOutputs } from '@/lib/trpc';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

import { NewServiceDialog } from './new-service-dialog';
import { EditServiceDialog } from './edit-service-dialog';

type Service = RouterOutputs['calendar']['getServices'][number];

export function Services() {
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deletingServiceId, setDeletingServiceId] = useState<string | null>(null);

  const { data: services, isLoading } = trpc.calendar.getServices.useQuery();
  const utils = trpc.useUtils();

  const deleteService = trpc.calendar.deleteService.useMutation({
    onSuccess: () => {
      utils.calendar.getServices.invalidate();
      toast.success('Service deleted successfully.');
      setIsDeleteDialogOpen(false);
      setDeletingServiceId(null);
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const handleEditClick = (service: Service) => {
    setEditingService(service);
    setIsEditDialogOpen(true);
  };

  const handleDeleteClick = (id: string) => {
    setDeletingServiceId(id);
    setIsDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (deletingServiceId) {
      deleteService.mutate({ id: deletingServiceId });
    }
  };

  if (isLoading) {
    return <div>Loading...</div>;
  }

  if (!services || services.length === 0) {
    return (
      <EmptyState
        icon={Plus}
        title="You haven't created any services yet"
        description="Get started by creating a new service."
        action={<NewServiceDialog />}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <NewServiceDialog />
      </div>
      <div className="border rounded-md">
        <div className="divide-y">
          {services.map((service) => (
            <div key={service.id} className="p-4 flex items-center justify-between">
              <div>
                <div className="font-medium">{service.name}</div>
                <div className="text-sm text-muted-foreground">
                  {service.duration} minutes
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" onClick={() => handleEditClick(service)}>
                  <Edit className="h-4 w-4" />
                </Button>
                <Link href={`/settings/services/${service.id}/availability`}>
                  <Button variant="outline" size="icon">
                    <Calendar className="h-4 w-4" />
                  </Button>
                </Link>
                <Button variant="destructive" size="icon" onClick={() => handleDeleteClick(service.id)}>
                  <Trash className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {editingService && (
        <EditServiceDialog
          service={editingService}
          open={isEditDialogOpen}
          onOpenChange={setIsEditDialogOpen}
        />
      )}

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the service and remove it from your marketplace.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} disabled={deleteService.isPending}>
              {deleteService.isPending ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
